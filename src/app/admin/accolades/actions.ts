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
