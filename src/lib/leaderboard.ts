import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { rankStudents } from "@/lib/ranking";

export type LeaderboardRow = { id: string; name: string; viewed: number; completed: number };
export type RecentCompletion = { studentId: string; studentName: string; paperTitle: string; subjectName: string; completedAt: string };

type ProgressRow = {
  student_id: string;
  status: "in_progress" | "completed";
  completed_at: string | null;
  updated_at: string;
  papers: { title: string; subjects: { name: string } | null } | null;
};

/** Every progress row (paged: Supabase returns at most 1,000 rows per request). */
async function loadAllProgress(admin: ReturnType<typeof createAdminClient>) {
  const all: ProgressRow[] = [];
  const PAGE = 1000;
  for (let from = 0; from < 100_000; from += PAGE) {
    const { data } = await admin
      .from("paper_progress")
      .select("student_id, status, completed_at, updated_at, papers(title, subjects(name))")
      .order("student_id")
      .order("paper_id")
      .range(from, from + PAGE - 1);
    const rows = (data ?? []) as unknown as ProgressRow[];
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}

/**
 * Leaderboard shown on the admin Overview and every student dashboard.
 * "Viewed" = papers a student has opened (completed ones included, since they were opened too).
 * Ranked by papers completed, then papers viewed, then whoever got there first.
 *
 * Only call this AFTER requireAdmin() or requireStudent() has verified the visitor.
 * It uses the server-only secret key, but returns nothing beyond names, counts and
 * recently completed paper titles: no emails or other account details.
 */
export async function loadLeaderboard() {
  const admin = createAdminClient();
  const [{ data: studentRows }, progress] = await Promise.all([
    admin.from("profiles").select("id, full_name").eq("role", "student").eq("status", "active"),
    loadAllProgress(admin),
  ]);

  const students = (studentRows ?? []) as { id: string; full_name: string }[];
  const names = new Map(students.map((s) => [s.id, s.full_name || "Student"]));

  // Same ranking rule as before, now shared with the accolade engine.
  const rows: LeaderboardRow[] = rankStudents(
    students.map((s) => ({ id: s.id, name: names.get(s.id)! })),
    progress,
  ).map(({ id, name, viewed, completed }) => ({ id, name, viewed, completed }));

  const recent: RecentCompletion[] = progress
    .filter((p) => p.status === "completed" && p.completed_at && p.papers && names.has(p.student_id))
    .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!))
    .slice(0, 6)
    .map((p) => ({
      studentId: p.student_id,
      studentName: names.get(p.student_id)!,
      paperTitle: p.papers!.title,
      subjectName: p.papers!.subjects?.name ?? "",
      completedAt: p.completed_at!,
    }));

  return { rows, recent };
}
