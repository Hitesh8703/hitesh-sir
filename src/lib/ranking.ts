// The ONE leaderboard ranking rule, shared by the leaderboard display and the
// accolade engine so they can never disagree. (Pure code: no database access.)
//
// Rank by papers completed, then papers viewed, then whoever reached their
// numbers first (earliest latest-activity), then name.

export type RankProgressRow = {
  student_id: string;
  status: "in_progress" | "completed";
  updated_at: string;
};

export type RankedStudent = {
  id: string;
  name: string;
  viewed: number;
  completed: number;
  lastActivity: string | null;
  rank: number; // 1-based
};

export function rankStudents(students: { id: string; name: string }[], progress: RankProgressRow[]): RankedStudent[] {
  const known = new Set(students.map((s) => s.id));
  const viewed = new Map<string, number>();
  const completed = new Map<string, number>();
  const last = new Map<string, string>();
  for (const p of progress) {
    if (!known.has(p.student_id)) continue;
    viewed.set(p.student_id, (viewed.get(p.student_id) ?? 0) + 1);
    if (p.status === "completed") completed.set(p.student_id, (completed.get(p.student_id) ?? 0) + 1);
    const prev = last.get(p.student_id);
    if (!prev || p.updated_at > prev) last.set(p.student_id, p.updated_at);
  }
  return students
    .map((s) => ({
      id: s.id,
      name: s.name,
      viewed: viewed.get(s.id) ?? 0,
      completed: completed.get(s.id) ?? 0,
      lastActivity: last.get(s.id) ?? null,
      rank: 0,
    }))
    .sort(
      (a, b) =>
        b.completed - a.completed ||
        b.viewed - a.viewed ||
        (a.lastActivity ?? "￿").localeCompare(b.lastActivity ?? "￿") ||
        a.name.localeCompare(b.name),
    )
    .map((s, i) => ({ ...s, rank: i + 1 }));
}
