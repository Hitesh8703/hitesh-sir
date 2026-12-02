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
  const { data } = await db.from("academic_terms").select("*").eq("id", id).maybeSingle<{
    id: string; name: string; is_current: boolean; closed_at: string | null;
    description?: string; starts_at?: string | null; ends_at?: string | null; begun_at?: string | null; finalized_at?: string | null;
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
  if (term.closed_at || term.finalized_at) return { error: "This semester is finished, so its subjects can no longer change." };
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
  if (!term) return;
  // The database does it in one step: freezes the previous standings, enrols and moves students.
  const { data: started, error } = await db.rpc("activate_semester", { p_term: term.id });
  if (error || !started) return;
  await finish(db, "term_made_current", { term: term.name });
}

export async function closeTerm(formData: FormData) {
  await requireAdmin();
  const db = createAdminClient();
  const term = await loadTerm(db, String(formData.get("termId") ?? ""));
  if (!term || term.closed_at || !term.begun_at) return;
  const { error } = await db.rpc("finalize_semester", { p_term: term.id });
  if (error) return; // never close without a saved result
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
  const { data: open } = await db.from("academic_terms").select("id").not("begun_at", "is", null).is("finalized_at", null);
  const allowed = new Set((open ?? []).map((t) => t.id as string));
  const { data: students } = await db.from("profiles").select("id, full_name, term_id").eq("role", "student");
  const changes: { student: string; to: string }[] = [];
  for (const s of students ?? []) {
    const value = formData.get(`term_${s.id}`);
    if (value === null) continue;
    const next = String(value) || null;
    if (next && !termName.has(next)) continue;
    if (next === s.term_id) continue;
    if (next && !allowed.has(next)) continue; // only a semester that is running
    const { error } = await db.from("profiles").update({ term_id: next }).eq("id", s.id).eq("role", "student");
    if (error) return { error: `Could not save: ${error.message}` };
    changes.push({ student: s.full_name as string, to: next ? termName.get(next)! : "current semester" });
  }
  if (!changes.length) return { success: "Nothing changed." };
  await finish(db, "student_terms_changed", { changes });
  return { success: `${changes.length} student${changes.length === 1 ? "" : "s"} moved.` };
}

/** "2027-01-15" (an India-time date) -> the exact moment that day starts, plus optional days. */
function istMidnight(date: string, plusDays = 0): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const t = Date.parse(`${date}T00:00:00+05:30`);
  return Number.isNaN(t) ? null : new Date(t + plusDays * 86_400_000).toISOString();
}

export async function saveTermDetails(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = createAdminClient();
  const term = await loadTerm(db, String(formData.get("termId") ?? ""));
  if (!term) return { error: "Semester not found." };
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Please give the semester a name." };
  const update: Record<string, string | null> = { name, description: String(formData.get("description") ?? "").trim().slice(0, 300) };

  // The dates of a finished semester are history and stay as they are.
  if (!term.finalized_at && !term.closed_at) {
    const rawStart = String(formData.get("startsOn") ?? "");
    const rawEnd = String(formData.get("endsOn") ?? "");
    const starts = rawStart ? istMidnight(rawStart) : null;
    const ends = rawEnd ? istMidnight(rawEnd, 1) : null; // the end date itself is included
    if ((rawStart && !starts) || (rawEnd && !ends)) return { error: "Please choose valid dates." };
    if (starts && ends && starts >= ends) return { error: "The end date must be after the start date." };
    const { data: others } = await db.from("academic_terms").select("name, starts_at, ends_at, begun_at, finalized_at").neq("id", term.id);
    if (term.begun_at) {
      const edge = async (ascending: boolean) =>
        (await db.from("term_activity").select("viewed_at, last_activity").eq("term_id", term.id).order(ascending ? "viewed_at" : "last_activity", { ascending }).limit(1).maybeSingle<{ viewed_at: string; last_activity: string }>()).data;
      const [first, last] = await Promise.all([edge(true), edge(false)]);
      if (starts && first && Date.parse(starts) > Date.parse(first.viewed_at)) return { error: "Students already have activity before that start date." };
      if (ends && last && Date.parse(ends) <= Date.parse(last.last_activity)) return { error: "Students already have activity after that end date." };
      if (starts && Date.parse(starts) > Date.now()) return { error: "This semester has already begun, so its start date can't be in the future." };
    } else if (starts) {
      if (Date.parse(starts) <= Date.now()) return { error: "Choose a future start date, or use “Start now”." };
      for (const o of others ?? []) {
        if (o.begun_at && !o.finalized_at && o.ends_at && Date.parse(o.ends_at as string) > Date.parse(starts)) return { error: `${o.name} ends after that start date. Semesters can't overlap.` };
        if (!o.begun_at && o.starts_at && Date.parse(o.starts_at as string) === Date.parse(starts)) return { error: `${o.name} starts on the same day.` };
      }
    } else if (ends) {
      return { error: "Set a start date as well." };
    }
    if (ends) {
      const clash = (others ?? []).find((o) => !o.begun_at && o.starts_at && (!starts || (o.starts_at as string) > starts) && Date.parse(o.starts_at as string) < Date.parse(ends));
      if (clash) return { error: `${clash.name} starts before that end date. Semesters can't overlap.` };
    }
    update.starts_at = starts;
    update.ends_at = ends;
  }
  const { error } = await db.from("academic_terms").update(update).eq("id", term.id);
  if (error) return { error: error.code === "23505" ? "A semester with this name already exists." : `Could not save: ${error.message}` };
  await finish(db, "term_details_changed", { term: name, starts: update.starts_at ?? null, ends: update.ends_at ?? null });
  return { success: "Semester saved." };
}

/** Who will take part in a semester that has not begun yet. */
export async function saveTermCohort(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const db = createAdminClient();
  const term = await loadTerm(db, String(formData.get("termId") ?? ""));
  if (!term || term.begun_at || term.closed_at || term.finalized_at) return { error: "Only a semester that hasn't begun can be planned here." };
  const chosen = new Set(formData.getAll("student").map(String));
  const [{ data: students }, { data: existing }] = await Promise.all([
    db.from("profiles").select("id").eq("role", "student"),
    db.from("term_enrollments").select("student_id").eq("term_id", term.id),
  ]);
  const valid = new Set((students ?? []).map((s) => s.id as string));
  const had = new Set((existing ?? []).map((r) => r.student_id as string));
  const add = [...chosen].filter((id) => valid.has(id) && !had.has(id));
  const remove = [...had].filter((id) => !chosen.has(id));
  if (add.length) {
    const { error } = await db.from("term_enrollments").upsert(add.map((student_id) => ({ term_id: term.id, student_id })), { onConflict: "term_id,student_id", ignoreDuplicates: true });
    if (error) return { error: `Could not save: ${error.message}` };
  }
  if (remove.length) {
    const { error } = await db.from("term_enrollments").delete().eq("term_id", term.id).in("student_id", remove);
    if (error) return { error: `Could not save: ${error.message}` };
  }
  await finish(db, "term_cohort_changed", { term: term.name, added: add, removed: remove });
  return { success: chosen.size ? `${chosen.size} student${chosen.size === 1 ? "" : "s"} will take part.` : "No one chosen: everyone in the outgoing semester will continue automatically." };
}
