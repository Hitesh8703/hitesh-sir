import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { rankStudents, type RankProgressRow } from "@/lib/ranking";

/*
 * Leaderboards. All of them use the ONE ranking rule in ranking.ts; only the activity differs:
 *   Semester   = what its enrolled students did during that semester, in that semester's subjects.
 *   Historical = everything done in every semester so far, each PDF counted once.
 * Finished semesters show their frozen final standings.
 */

export type LeaderboardRow = { id: string; name: string; viewed: number; completed: number };
export type RecentCompletion = { studentId: string; studentName: string; paperTitle: string; subjectName: string; completedAt: string };
export type TermInfo = {
  id: string; name: string; description: string; is_current: boolean;
  starts_at: string | null; ends_at: string | null; begun_at: string | null; finalized_at: string | null; closed_at: string | null;
};
export type Leaderboards = {
  /** The semester being shown now (null during a break with nothing active). */
  semester: { term: TermInfo; rows: LeaderboardRow[]; totalPapers: number; ended: boolean } | null;
  /** Locked (null) until a second semester has begun. */
  historical: { rows: LeaderboardRow[]; totalPapers: number } | null;
  /** Next planned semester, for the locked state. */
  next: TermInfo | null;
  finished: { term: TermInfo; rows: LeaderboardRow[] }[];
  recent: RecentCompletion[];
};

type Db = ReturnType<typeof createAdminClient>;
type Activity = RankProgressRow & { term_id: string; paper_id: string; subject_id: string };

/** Pages through a table (Supabase returns at most 1,000 rows per request). */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const all: T[] = [];
  const PAGE = 1000;
  for (let from = 0; from < 200_000; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}

const strip = (rows: ReturnType<typeof rankStudents>): LeaderboardRow[] => rows.map(({ id, name, viewed, completed }) => ({ id, name, viewed, completed }));

async function loadRecent(db: Db, names: Map<string, string>): Promise<RecentCompletion[]> {
  const { data } = await db
    .from("paper_progress")
    .select("student_id, completed_at, papers(title, subjects(name))")
    .eq("status", "completed")
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false })
    .limit(40);
  return ((data ?? []) as unknown as { student_id: string; completed_at: string; papers: { title: string; subjects: { name: string } | null } | null }[])
    .filter((p) => p.papers && names.has(p.student_id))
    .slice(0, 6)
    .map((p) => ({
      studentId: p.student_id,
      studentName: names.get(p.student_id)!,
      paperTitle: p.papers!.title,
      subjectName: p.papers!.subjects?.name ?? "",
      completedAt: p.completed_at,
    }));
}

/** All-time activity: one row per student and PDF (completed if it was completed in any semester). */
function cumulative(activity: Activity[]): RankProgressRow[] {
  const merged = new Map<string, RankProgressRow>();
  for (const a of activity) {
    const key = `${a.student_id}|${a.paper_id}`;
    const m = merged.get(key);
    if (!m) {
      merged.set(key, { student_id: a.student_id, status: a.status, updated_at: a.updated_at });
    } else {
      if (a.status === "completed") m.status = "completed";
      if (a.updated_at > m.updated_at) m.updated_at = a.updated_at;
    }
  }
  return [...merged.values()];
}

/**
 * Only call this AFTER requireAdmin() / requireStudent() / requireUser() has verified the
 * visitor. It uses the server-only secret key, but returns nothing beyond names, counts and
 * recently completed paper titles: no emails or other account details.
 */
export const loadLeaderboards = cache(async (): Promise<Leaderboards> => {
  const db = createAdminClient();
  // Starts a semester whose date has arrived (the database does it once, safely).
  await db.rpc("apply_due_semesters");
  const [{ data: studentRows }, termsRes, { data: subjectRows }, { data: paperRows }] = await Promise.all([
    db.from("profiles").select("id, full_name").eq("role", "student").eq("status", "active"),
    db.from("academic_terms").select("id, name, description, is_current, starts_at, ends_at, begun_at, finalized_at, closed_at").order("created_at"),
    db.from("term_subjects").select("term_id, subject_id"),
    db.from("papers").select("id, subject_id"),
  ]);
  const students = ((studentRows ?? []) as { id: string; full_name: string }[]).map((s) => ({ id: s.id, name: s.full_name || "Student" }));
  const names = new Map(students.map((s) => [s.id, s.name]));
  const recent = await loadRecent(db, names);
  const papers = (paperRows ?? []) as { id: string; subject_id: string }[];

  if (termsRes.error) {
    // Before semesters-1.sql: the single leaderboard, exactly as it always was.
    const progress = await fetchAll<RankProgressRow>((f, t) =>
      db.from("paper_progress").select("student_id, status, updated_at").order("student_id").order("paper_id").range(f, t));
    const term = { id: "", name: "Current semester", description: "", is_current: true, starts_at: null, ends_at: null, begun_at: null, finalized_at: null, closed_at: null };
    return { semester: { term, rows: strip(rankStudents(students, progress)), totalPapers: papers.length, ended: false }, historical: null, next: null, finished: [], recent };
  }

  const terms = termsRes.data as TermInfo[];
  const [raw, enrolled, standings] = await Promise.all([
    fetchAll<Omit<Activity, "updated_at"> & { last_activity: string }>((f, t) =>
      db.from("term_activity").select("term_id, student_id, paper_id, subject_id, status, last_activity").order("term_id").order("student_id").order("paper_id").range(f, t)),
    fetchAll<{ term_id: string; student_id: string }>((f, t) =>
      db.from("term_enrollments").select("term_id, student_id").order("term_id").order("student_id").range(f, t)),
    fetchAll<{ term_id: string; rank: number; student_id: string | null; student_name: string; viewed: number; completed: number }>((f, t) =>
      db.from("term_standings").select("term_id, rank, student_id, student_name, viewed, completed").order("term_id").order("rank").range(f, t)),
  ]);
  const activity: Activity[] = raw.map(({ last_activity, ...a }) => ({ ...a, updated_at: last_activity }));
  const subs = (subjectRows ?? []) as { term_id: string; subject_id: string }[];
  const assigned = new Set(subs.map((s) => s.subject_id));
  /** A subject counts in its semesters; one not assigned to any semester counts in all. */
  const counts = (termId: string) => {
    const mine = new Set(subs.filter((s) => s.term_id === termId).map((s) => s.subject_id));
    return (subjectId: string) => mine.has(subjectId) || !assigned.has(subjectId);
  };

  const current = terms.find((t) => t.is_current && !t.finalized_at) ?? null;
  let semester: Leaderboards["semester"] = null;
  if (current) {
    const inTerm = counts(current.id);
    const members = new Set(enrolled.filter((e) => e.term_id === current.id).map((e) => e.student_id));
    semester = {
      term: current,
      rows: strip(rankStudents(students.filter((s) => members.has(s.id)), activity.filter((a) => a.term_id === current.id && inTerm(a.subject_id)))),
      totalPapers: papers.filter((p) => inTerm(p.subject_id)).length,
      ended: !!current.ends_at && Date.parse(current.ends_at) <= Date.now(),
    };
  }

  const begun = terms.filter((t) => t.begun_at);
  return {
    semester,
    historical: begun.length >= 2 ? { rows: strip(rankStudents(students, cumulative(activity))), totalPapers: papers.length } : null,
    next: terms.filter((t) => !t.begun_at && !t.closed_at).sort((a, b) => (a.starts_at ?? "9").localeCompare(b.starts_at ?? "9"))[0] ?? null,
    finished: terms
      .filter((t) => t.finalized_at)
      .map((term) => ({
        term,
        rows: standings
          .filter((s) => s.term_id === term.id)
          .map((s) => ({ id: s.student_id ?? `${term.id}-${s.rank}`, name: s.student_name, viewed: s.viewed, completed: s.completed })),
      }))
      .reverse(),
    recent,
  };
});
