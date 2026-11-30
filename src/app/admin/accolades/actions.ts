"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAccoladeEngine } from "@/lib/accolades/engine";
import { SUBJECT_ACCOLADES } from "@/lib/accolades/evaluate";
import type { ActionState } from "@/lib/types";

function done() {
  revalidatePath("/", "layout");
}

/** One-time historical backfill (safe to repeat: it never duplicates awards). */
export async function runBackfill(): Promise<ActionState> {
  await requireAdmin();
  const res = await runAccoladeEngine({ via: "backfill", wait: true });
  done();
  if (res.error) return { error: `The accolade check failed: ${res.error}` };
  if (!res.ran) return { warning: "Another accolade check was already running. Please try again in a few seconds." };
  return { success: `Done. ${res.changes} accolade change${res.changes === 1 ? "" : "s"} recorded.` };
}

export async function recheckNow(): Promise<ActionState> {
  await requireAdmin();
  const res = await runAccoladeEngine({ wait: true });
  done();
  if (res.error) return { error: `The accolade check failed: ${res.error}` };
  if (!res.ran) return { warning: "Accolades haven't been initialised yet, or a check is already running." };
  return { success: res.changes ? `${res.changes} change${res.changes === 1 ? "" : "s"} applied.` : "Everything was already up to date." };
}

export async function setAccoladeEnabled(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const enabled = formData.get("enabled") === "true";
  const db = createAdminClient();
  await db.from("accolades").update({ is_enabled: enabled, updated_at: new Date().toISOString() }).eq("id", id);
  // Re-enabling recalculates eligibility (history is never deleted either way).
  if (enabled) await runAccoladeEngine({ wait: true });
  done();
}

export async function setSubjectLink(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "") || null;
  if (!(SUBJECT_ACCOLADES as readonly string[]).includes(id)) return;
  await createAdminClient().from("accolades").update({ subject_id: subjectId, updated_at: new Date().toISOString() }).eq("id", id);
  await runAccoladeEngine({ wait: true });
  done();
}

async function loadActiveStudent(studentId: string) {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("id, full_name, role, status")
    .eq("id", studentId)
    .maybeSingle<{ id: string; full_name: string; role: string; status: string }>();
  return data && data.role === "student" && data.status === "active" ? data : null;
}

export async function awardHiddenGem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const student = await loadActiveStudent(String(formData.get("studentId") ?? ""));
  if (!student) return { error: "Please choose an active student." };
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300) || null;
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data: row } = await db
    .from("student_accolades")
    .select("is_active, times_earned")
    .eq("student_id", student.id)
    .eq("accolade_id", "hidden-gem")
    .maybeSingle<{ is_active: boolean; times_earned: number }>();
  if (row?.is_active) return { error: `${student.full_name} already holds The Hidden Gem.` };
  const { error } = row
    ? await db
        .from("student_accolades")
        .update({ is_active: true, last_earned_at: now, times_earned: row.times_earned + 1, note: reason, revoke_reason: null, updated_at: now })
        .eq("student_id", student.id)
        .eq("accolade_id", "hidden-gem")
    : await db.from("student_accolades").insert({
        student_id: student.id, accolade_id: "hidden-gem", is_active: true, first_earned_at: now, last_earned_at: now,
        times_earned: 1, note: reason, updated_at: now,
      });
  if (error) return { error: `Could not award it: ${error.message}` };
  await db.from("accolade_events").insert({ student_id: student.id, accolade_id: "hidden-gem", event: "awarded", via: "admin", reason });
  await runAccoladeEngine({ wait: true }); // e.g. The Collector may now apply
  done();
  return { success: `The Hidden Gem awarded to ${student.full_name}.` };
}

export async function revokeHiddenGem(formData: FormData) {
  await requireAdmin();
  const studentId = String(formData.get("studentId") ?? "");
  const db = createAdminClient();
  const now = new Date().toISOString();
  const reason = "Revoked by Hitesh Sir";
  const { data } = await db
    .from("student_accolades")
    .update({ is_active: false, last_revoked_at: now, revoke_reason: reason, updated_at: now })
    .eq("student_id", studentId)
    .eq("accolade_id", "hidden-gem")
    .eq("is_active", true)
    .select("student_id");
  if (data?.length) {
    await db.from("accolade_events").insert({ student_id: studentId, accolade_id: "hidden-gem", event: "revoked", via: "admin", reason });
  }
  done();
}

// ---------------- Subject mastery deadlines (explicit, audited) ----------------

/** "2026-12-07T12:00" typed in India time -> exact instant. */
function istInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const t = Date.parse(`${value}:00+05:30`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export async function changeDeadline(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const accoladeId = String(formData.get("accoladeId") ?? "");
  if (!(SUBJECT_ACCOLADES as readonly string[]).includes(accoladeId)) return { error: "Deadlines apply only to the five subject accolades." };
  const newDeadline = istInputToIso(String(formData.get("deadline") ?? ""));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  const newTermInput = String(formData.get("term") ?? "").trim().slice(0, 80);
  if (!newDeadline) return { error: "Please enter a valid date and time." };
  if (!reason) return { error: "Please give a reason. Every deadline change is recorded." };
  if (Date.parse(newDeadline) <= Date.now()) return { error: "The new deadline must be in the future." };

  const db = createAdminClient();
  const { data: current } = await db
    .from("accolade_deadlines")
    .select("id, term, deadline")
    .eq("accolade_id", accoladeId)
    .is("superseded_at", null)
    .maybeSingle<{ id: number; term: string; deadline: string }>();

  const expired = current ? Date.parse(current.deadline) <= Date.now() : false;
  // An expired deadline is never silently extended or reset: only an explicitly named NEW term can follow it.
  if (expired && (!newTermInput || newTermInput === current!.term)) {
    return { error: `This term's deadline has already passed. To open it again you must start a new term with a different name.` };
  }
  const term = expired ? newTermInput : newTermInput || current?.term || "Current term";
  const action = !current ? "created" : expired || term !== current.term ? "new_term" : "changed";
  const now = new Date().toISOString();
  if (current) {
    const { error } = await db.from("accolade_deadlines").update({ superseded_at: now }).eq("id", current.id).is("superseded_at", null);
    if (error) return { error: `Could not update: ${error.message}` };
  }
  const { error } = await db.from("accolade_deadlines").insert({ accolade_id: accoladeId, term, deadline: newDeadline });
  if (error) return { error: `Could not save: ${error.message}` };
  await db.from("accolade_deadline_audit").insert({
    accolade_id: accoladeId, action, old_term: current?.term ?? null, new_term: term,
    old_deadline: current?.deadline ?? null, new_deadline: newDeadline, reason,
  });
  await runAccoladeEngine({ wait: true });
  done();
  return { success: action === "new_term" ? `New term "${term}" started.` : "Deadline updated and recorded." };
}

// ---------------- Identity card class thresholds ----------------

export async function updateCardThresholds(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const classes = ["silver", "gold", "diamond", "mythic"] as const;
  const values = classes.map((c) => Number(formData.get(c)));
  if (values.some((v) => !Number.isInteger(v) || v < 1 || v > 100)) return { error: "Each threshold must be a whole number from 1 to 100." };
  for (let i = 1; i < values.length; i++) if (values[i] <= values[i - 1]) return { error: "Each class must need more accolades than the one before it." };
  const db = createAdminClient();
  for (let i = 0; i < classes.length; i++) {
    const { error } = await db.from("card_classes").update({ min_distinct: values[i] }).eq("class", classes[i]);
    if (error) return { error: `Could not save: ${error.message}` };
  }
  // Lower thresholds can upgrade cards straight away; cards are never downgraded.
  await runAccoladeEngine({ wait: true });
  done();
  return { success: "Card thresholds saved. Existing cards keep their class; any new upgrades have been applied." };
}
