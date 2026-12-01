"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAccoladeEngine } from "@/lib/accolades/engine";
import type { ActionState } from "@/lib/types";

/*
 * Semesters (academic terms): which subjects belong to each, which semester each student
 * is in, and archived subjects. Only Hitesh can change these; every change is recorded in
 * accolade_admin_audit, and accolades are re-checked straight away.
 */

type Db = ReturnType<typeof createAdminClient>;

async function audit(db: Db, action: string, details: Record<string, unknown>) {
  await db.from("accolade_admin_audit").insert({ action, details });
}

async function finish(db: Db, action: string, details: Record<string, unknown>) {
  await audit(db, action, details);
  await runAccoladeEngine({ wait: true });
  revalidatePath("/", "layout");
}

async function loadTerm(db: Db, id: string) {
  const { data } = await db.from("academic_terms").select("id, name, is_current, closed_at").eq("id", id).maybeSingle<{
    id: string; name: string; is_current: boolean; closed_at: string | null;
  }>();
  return data;
}

export async function createTerm(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const copyFrom = String(formData.get("copyFrom") ?? "");
  if (!name) return { error: "Please give the semester a name, e.g. Semester 4." };
  const db = createAdminClient();
  const { data: term, error } = await db.from("academic_terms").insert({ name }).select("id").single<{ id: string }>();
  if (error) return { error: error.code === "23505" ? "A semester with this name already exists." : `Could not create it: ${error.message}` };
  if (copyFrom) {
    const { data: subs } = await db.from("term_subjects").select("subject_id").eq("term_id", copyFrom);
    const rows = (subs ?? []).map((s) => ({ term_id: term.id, subject_id: s.subject_id as string }));
    if (rows.length) await db.from("term_subjects").insert(rows);
  }
  await finish(db, "term_created", { term: name, copied_from: copyFrom || null });
  return { success: `"${name}" created. Choose its subjects, then make it the current semester when it starts.` };
}

export async function saveTermSubjects(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = createAdminClient();
  const term = await loadTerm(db, String(formData.get("termId") ?? ""));
  if (!term) return { error: "Semester not found." };
  // A closed semester's subject set is frozen forever (its accolades were judged against it).
  if (term.closed_at) return { error: "This semester is closed, so its subjects can no longer change." };
  const chosen = new Set(formData.getAll("subject").map(String));
  const { data: existing } = await db.from("term_subjects").select("subject_id").eq("term_id", term.id);
  const had = new Set((existing ?? []).map((r) => r.subject_id as string));
  const add = [...chosen].filter((s) => !had.has(s));
  const remove = [...had].filter((s) => !chosen.has(s));
  if (add.length) {
    const { error } = await db.from("term_subjects").insert(add.map((subject_id) => ({ term_id: term.id, subject_id })));
    if (error) return { error: `Could not save: ${error.message}` };
  }
  if (remove.length) {
    const { error } = await db.from("term_subjects").delete().eq("term_id", term.id).in("subject_id", remove);
    if (error) return { error: `Could not save: ${error.message}` };
  }
  if (!add.length && !remove.length) return { success: "Nothing changed." };
  await finish(db, "term_subjects_changed", { term: term.name, added: add, removed: remove });
  return { success: "Subjects saved. Earned permanent accolades are never taken back." };
}

export async function makeTermCurrent(formData: FormData) {
  await requireAdmin();
  const db = createAdminClient();
  const term = await loadTerm(db, String(formData.get("termId") ?? ""));
  if (!term || term.closed_at || term.is_current) return;
  await db.from("academic_terms").update({ is_current: false }).eq("is_current", true);
  await db.from("academic_terms").update({ is_current: true }).eq("id", term.id);
  await finish(db, "term_made_current", { term: term.name });
}

export async function closeTerm(formData: FormData) {
  await requireAdmin();
  const db = createAdminClient();
  const term = await loadTerm(db, String(formData.get("termId") ?? ""));
  if (!term || term.closed_at) return;
  await db.from("academic_terms").update({ closed_at: new Date().toISOString(), is_current: false }).eq("id", term.id).is("closed_at", null);
  await finish(db, "term_closed", { term: term.name });
}

export async function setSubjectArchived(formData: FormData) {
  await requireAdmin();
  const db = createAdminClient();
  const id = String(formData.get("subjectId") ?? "");
  const archive = formData.get("archive") === "true";
  const { data: subject } = await db.from("subjects").select("name").eq("id", id).maybeSingle<{ name: string }>();
  if (!subject) return;
  await db.from("subjects").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", id);
  await finish(db, archive ? "subject_archived" : "subject_unarchived", { subject: subject.name });
}

export async function saveStudentTerms(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = createAdminClient();
  const { data: terms } = await db.from("academic_terms").select("id, name");
  const termName = new Map((terms ?? []).map((t) => [t.id as string, t.name as string]));
  const { data: students } = await db.from("profiles").select("id, full_name, term_id").eq("role", "student");
  const changes: { student: string; to: string }[] = [];
  for (const s of students ?? []) {
    const value = formData.get(`term_${s.id}`);
    if (value === null) continue;
    const next = String(value) || null;
    if (next && !termName.has(next)) continue;
    if (next === s.term_id) continue;
    const { error } = await db.from("profiles").update({ term_id: next }).eq("id", s.id).eq("role", "student");
    if (error) return { error: `Could not save: ${error.message}` };
    changes.push({ student: s.full_name as string, to: next ? termName.get(next)! : "current semester" });
  }
  if (!changes.length) return { success: "Nothing changed." };
  await finish(db, "student_terms_changed", { changes });
  return { success: `${changes.length} student${changes.length === 1 ? "" : "s"} moved.` };
}
