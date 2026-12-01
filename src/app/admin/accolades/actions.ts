"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAccoladeEngine } from "@/lib/accolades/engine";
import { MASTERY_CATEGORY } from "@/lib/accolades/evaluate";
import type { ActionState } from "@/lib/types";

function done() {
  revalidatePath("/", "layout");
}

async function isMasteryAccolade(id: string) {
  const { data } = await createAdminClient().from("accolades").select("category").eq("id", id).maybeSingle<{ category: string }>();
  return data?.category === MASTERY_CATEGORY;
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
  await adminAudit(enabled ? "accolade_switched_on" : "accolade_switched_off", { accolade: id });
  // Re-enabling recalculates eligibility (history is never deleted either way).
  if (enabled) await runAccoladeEngine({ wait: true });
  done();
}

export async function setSubjectLink(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "") || null;
  if (!(await isMasteryAccolade(id))) return;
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
  if (!(await isMasteryAccolade(accoladeId))) return { error: "Deadlines apply only to subject-mastery accolades." };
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

// ---------------- Artwork uploads and new subject-mastery accolades ----------------

const ART_BUCKET = "accolade-art";
const MAX_ART_BYTES = 900 * 1024; // stays under the 1 MB server-action request limit

/** Validates a PNG/WebP by its actual bytes (not just its name) and uploads it. */
async function uploadArtwork(id: string, file: FormDataEntryValue | null): Promise<{ url: string } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: "Please choose an artwork image (PNG or WebP)." };
  if (file.size > MAX_ART_BYTES) return { error: "The image must be smaller than 900 KB." };
  const buf = Buffer.from(await file.arrayBuffer());
  const isPng = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (!isPng && !isWebp) return { error: "Only PNG or WebP images are allowed." };
  const path = `${id}-${Date.now()}.${isPng ? "png" : "webp"}`;
  const storage = createAdminClient().storage.from(ART_BUCKET);
  const { error } = await storage.upload(path, buf, { contentType: isPng ? "image/png" : "image/webp", upsert: false });
  if (error) return { error: `Upload failed: ${error.message}. Has supabase/accolades-4.sql been run?` };
  return { url: storage.getPublicUrl(path).data.publicUrl };
}

async function adminAudit(action: string, details: Record<string, unknown>) {
  await createAdminClient().from("accolade_admin_audit").insert({ action, details });
}

export async function replaceArtwork(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const db = createAdminClient();
  const { data: def } = await db.from("accolades").select("name, artwork, secret").eq("id", id).maybeSingle<{ name: string; artwork: string; secret: boolean }>();
  if (!def || def.secret) return { error: "This accolade's artwork cannot be changed here." };
  const up = await uploadArtwork(id, formData.get("artwork"));
  if ("error" in up) return up;
  const { error } = await db.from("accolades").update({ artwork: up.url, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: `Could not save: ${error.message}` };
  await adminAudit("artwork_replaced", { accolade: def.name, old: def.artwork, new: up.url });
  done();
  return { success: `New artwork saved for ${def.name}.` };
}

export async function createMasteryAccolade(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = createAdminClient();
  const subjectId = String(formData.get("subjectId") ?? "");
  const termId = String(formData.get("termId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const description = String(formData.get("description") ?? "").trim().slice(0, 200);
  const deadlineInput = String(formData.get("deadline") ?? "");
  if (!name || !description) return { error: "Please enter a name and a short description." };
  const [{ data: subject }, { data: term }] = await Promise.all([
    db.from("subjects").select("id, name").eq("id", subjectId).maybeSingle<{ id: string; name: string }>(),
    db.from("academic_terms").select("id, name, closed_at").eq("id", termId).maybeSingle<{ id: string; name: string; closed_at: string | null }>(),
  ]);
  if (!subject) return { error: "Please choose a subject." };
  if (!term || term.closed_at) return { error: "Please choose an open semester." };
  const deadline = deadlineInput ? istInputToIso(deadlineInput) : null;
  if (deadlineInput && (!deadline || Date.parse(deadline) <= Date.now())) return { error: "The deadline must be a valid date and time in the future." };
  const { data: dup } = await db.from("accolades").select("id").eq("category", MASTERY_CATEGORY).eq("subject_id", subject.id).eq("term_id", term.id).limit(1);
  if (dup?.length) return { error: `${subject.name} already has a mastery accolade in ${term.name}.` };

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "mastery";
  const id = `${slug}-${crypto.randomUUID().slice(0, 6)}`;
  const up = await uploadArtwork(id, formData.get("artwork"));
  if ("error" in up) return up;
  const { data: last } = await db.from("accolades").select("sort_order").order("sort_order", { ascending: false }).limit(1);
  const { error } = await db.from("accolades").insert({
    id, name, category: MASTERY_CATEGORY, kind: "permanent", rarity: "uncommon", manual_only: false, is_enabled: true,
    artwork: up.url, subject_id: subject.id, term_id: term.id, description,
    criteria: `Complete every question paper AND study-material PDF available in ${subject.name}${deadline ? " before the deadline" : " at the time"}.`,
    sort_order: ((last?.[0]?.sort_order as number) ?? 100) + 1,
    backfilled_at: null, // its history is checked on the next engine run
  });
  if (error) return { error: error.code === "23505" ? "Please try again (name clash)." : `Could not create it: ${error.message}` };
  if (deadline) {
    await db.from("accolade_deadlines").insert({ accolade_id: id, term: term.name, deadline });
    await db.from("accolade_deadline_audit").insert({ accolade_id: id, action: "created", new_term: term.name, new_deadline: deadline, reason: "New subject-mastery accolade" });
  }
  await adminAudit("mastery_accolade_created", { accolade: name, subject: subject.name, term: term.name, deadline });
  await runAccoladeEngine({ wait: true });
  done();
  return { success: `${name} created for ${subject.name} (${term.name}).` };
}

// ---------------- Identity card class thresholds ----------------

export async function updateCardThresholds(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const classes = ["silver", "gold", "diamond", "mythic", "obsidian", "celestial", "ethereal", "divine", "transcendent", "apex"] as const;
  const values = classes.map((c) => Number(formData.get(c)));
  if (values.some((v) => !Number.isInteger(v) || v < 1 || v > 200)) return { error: "Each threshold must be a whole number from 1 to 200." };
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

// ---------------------------------------------------------------------------------------
// Classification (primary type + tags). Rarity is never editable: the database calculates it.
// ---------------------------------------------------------------------------------------

const TYPES = ["permanent", "dynamic", "just_for_fun"] as const;

export async function setAccoladeClassification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const primaryType = String(formData.get("primaryType") ?? "");
  const wanted = [...new Set(formData.getAll("tags").map(String))];
  const db = createAdminClient();
  const { data: def } = await db.from("accolades").select("id, name, kind, secret, primary_type").eq("id", id)
    .maybeSingle<{ id: string; name: string; kind: "permanent" | "dynamic"; secret: boolean; primary_type: string }>();
  if (!def) return { error: "That accolade no longer exists." };
  if (!(TYPES as readonly string[]).includes(primaryType)) return { error: "Choose a primary type." };
  // The primary type may only describe the accolade's real behaviour (or Just for Fun on top of
  // it). Changing how it is actually earned or lost would change who holds it, so not here.
  if (primaryType !== def.kind && primaryType !== "just_for_fun") {
    return { error: `${def.name} is ${def.kind === "dynamic" ? "lost when the criteria stop being met" : "kept forever once earned"}, so it can only be ${def.kind === "dynamic" ? "Dynamic" : "Permanent"} or Just for Fun.` };
  }
  const { data: tagRows } = await db.from("accolade_tags").select("id");
  const valid = new Set((tagRows ?? []).map((t) => t.id as string));
  if (wanted.some((t) => !valid.has(t))) return { error: "One of those tags no longer exists. Reload the page and try again." };
  if (def.secret && !wanted.includes("secret")) return { error: "The secret accolade must stay Secret." };

  const { data: current } = await db.from("accolade_tag_links").select("tag_id").eq("accolade_id", id);
  const have = new Set((current ?? []).map((r) => r.tag_id as string));
  const add = wanted.filter((t) => !have.has(t));
  const remove = [...have].filter((t) => !wanted.includes(t));

  if (primaryType !== def.primary_type) {
    const { error } = await db.from("accolades").update({ primary_type: primaryType, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return { error: "Could not save the primary type." };
  }
  if (add.length) {
    const { error } = await db.from("accolade_tag_links").upsert(add.map((tag_id) => ({ accolade_id: id, tag_id })), { onConflict: "accolade_id,tag_id", ignoreDuplicates: true });
    if (error) return { error: "Could not add the tags." };
  }
  if (remove.length) {
    const { error } = await db.from("accolade_tag_links").delete().eq("accolade_id", id).in("tag_id", remove);
    if (error) return { error: "Could not remove the tags." };
  }
  if (primaryType === def.primary_type && !add.length && !remove.length) return { success: "No changes." };
  await adminAudit("accolade_classified", { accolade: def.name, primaryType, added: add, removed: remove });
  done();
  return { success: "Saved." };
}

export async function createAccoladeTag(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const label = String(formData.get("label") ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const description = String(formData.get("description") ?? "").trim().slice(0, 300);
  if (label.length < 2) return { error: "Give the tag a name (at least 2 characters)." };
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(id)) return { error: "Start the tag name with a letter." };
  const db = createAdminClient();
  const { error } = await db.from("accolade_tags").insert({ id, label, description, builtin: false, sort_order: 100 });
  if (error) return { error: error.code === "23505" ? "A tag with that name already exists." : "Could not create the tag." };
  await adminAudit("accolade_tag_created", { tag: label });
  done();
  return { success: `Tag "${label}" created. Tick it on any accolade below.` };
}

export async function deleteAccoladeTag(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const db = createAdminClient();
  const { data: tag } = await db.from("accolade_tags").select("label, builtin").eq("id", id).maybeSingle<{ label: string; builtin: boolean }>();
  if (!tag || tag.builtin) return; // built-in tags stay (the database refuses too)
  await db.from("accolade_tags").delete().eq("id", id);
  await adminAudit("accolade_tag_deleted", { tag: tag.label });
  done();
}

/** Re-runs the rarity calculation for every accolade (it only records real changes). */
export async function recalcRarityNow(): Promise<ActionState> {
  await requireAdmin();
  const { error } = await createAdminClient().rpc("recalc_all_accolade_rarity", { p_reason: "re-checked by admin" });
  done();
  if (error) return { error: "Could not recalculate. Has supabase/accolades-5.sql been run?" };
  return { success: "Rarity re-checked. Anything that had changed is now up to date." };
}
