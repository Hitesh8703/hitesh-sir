// Accolade rules: decides, from the portal's own records, which accolades each
// active student currently qualifies for. Pure code (no database access), so
// it is fully testable and is the single source of truth for every criterion.

import { rankStudents, type RankedStudent } from "@/lib/ranking";

export type PaperKind = "question_paper" | "study_material";

export const SUBJECT_ACCOLADES = [
  "statistics-specialist",
  "accounts-ace",
  "macro-master",
  "people-person",
  "marketing-maven",
] as const;
export type SubjectAccoladeId = (typeof SUBJECT_ACCOLADES)[number];

export type EvalInput = {
  now: Date;
  students: { id: string; name: string }[]; // active students only
  papers: { id: string; subject_id: string; kind: PaperKind }[]; // every available PDF
  progress: { student_id: string; paper_id: string; status: "in_progress" | "completed"; updated_at: string }[];
  /** Completion log (database-stamped, append-only); id order = order recorded by the server. */
  completions: { id: number; student_id: string; paper_id: string; completed_at: string; event?: "completed" | "uncompleted" }[];
  /** Subject-mastery deadlines (ISO time) for the current term; null/missing = no deadline. */
  deadlines?: Partial<Record<SubjectAccoladeId, string | null>>;
  /** When each PDF was published / deleted (survives deletion). Missing = use current PDFs. */
  publications?: { paper_id: string; subject_id: string; published_at: string; deleted_at: string | null }[];
  /** Subject linked to each subject accolade (null if not linked). */
  subjectOf: Record<SubjectAccoladeId, string | null>;
  /** Accolade types each student has EVER earned (for Five-Star and Collector). */
  everEarned: Map<string, Set<string>>;
  /** Currently active dynamic accolades (needed for The Comeback). */
  activeNow: Map<string, Set<string>>;
  /** Comeback memory: has the student been outside the top 5 since their last comeback? */
  comebackArmed: Map<string, boolean>;
};

export type StudentEval = {
  rank: number;
  eligible: Set<string>;
  /** Human-readable current status per accolade (shown in the detail popup). */
  status: Record<string, string>;
  /** Why a dynamic accolade is not (or no longer) held. */
  notHeldReason: Record<string, string>;
  /** Original achievement time, only where recorded timestamps prove it. */
  achievedAt: Record<string, string>;
  metrics: {
    viewedQP: number; completedQP: number; viewedSM: number; completedSM: number;
    viewedAll: number; completedAll: number; streak: number; bestStreak: number;
  };
  comebackArmed: boolean;
  /** Subject mastery: progress towards the frozen resource set, and the deadline. */
  subjectProgress: Record<string, { done: number; total: number; deadline: string | null; closed: boolean }>;
};

const TZ_OFFSET_MS = 5.5 * 3600 * 1000; // India Standard Time (UTC+5:30, no daylight saving)

/** Calendar date (YYYY-MM-DD) in India time. */
export function istDate(iso: string | Date): string {
  const t = (typeof iso === "string" ? new Date(iso) : iso).getTime() + TZ_OFFSET_MS;
  return new Date(t).toISOString().slice(0, 10);
}
/** Hour of day (0–23) in India time. */
export function istHour(iso: string): number {
  return new Date(new Date(iso).getTime() + TZ_OFFSET_MS).getUTCHours();
}
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function pretty(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}
function pct(n: number): string {
  return `${Math.floor(n * 10) / 10}%`.replace(".0%", "%");
}

export function evaluateAccolades(input: EvalInput): { ranked: RankedStudent[]; byStudent: Map<string, StudentEval> } {
  const paperById = new Map(input.papers.map((p) => [p.id, p]));
  const allQP = input.papers.filter((p) => p.kind === "question_paper");
  const total = input.papers.length;
  const fiveSubjects = SUBJECT_ACCOLADES.map((a) => input.subjectOf[a]);
  const fiveReady = fiveSubjects.every((s): s is string => !!s);

  // Leaderboard (exactly the same rule the leaderboard shows). Progress for deleted
  // PDFs no longer exists (database cascade), so it never counts.
  const progress = input.progress.filter((p) => paperById.has(p.paper_id));
  const ranked = rankStudents(input.students, progress);
  const rankOf = new Map(ranked.map((r) => [r.id, r]));
  const n = ranked.length;

  // First completion of each paper by each student (undo + redo never counts twice),
  // and the first student ever recorded completing each paper.
  const firstByStudentPaper = new Map<string, { id: number; completed_at: string }>();
  const firstByPaper = new Map<string, { id: number; student_id: string; completed_at: string }>();
  const completionsInOrder = [...input.completions].sort((a, b) => a.id - b.id);
  for (const c of completionsInOrder) {
    if ((c.event ?? "completed") !== "completed" || !paperById.has(c.paper_id)) continue;
    const key = `${c.student_id}|${c.paper_id}`;
    if (!firstByStudentPaper.has(key)) firstByStudentPaper.set(key, { id: c.id, completed_at: c.completed_at });
    if (!firstByPaper.has(c.paper_id)) firstByPaper.set(c.paper_id, { id: c.id, student_id: c.student_id, completed_at: c.completed_at });
  }

  const today = istDate(input.now);
  const yesterday = addDays(today, -1);
  const byStudent = new Map<string, StudentEval>();

  for (const s of input.students) {
    const mine = progress.filter((p) => p.student_id === s.id);
    const viewedIds = new Set(mine.map((p) => p.paper_id));
    const doneIds = new Set(mine.filter((p) => p.status === "completed").map((p) => p.paper_id));
    const isQP = (id: string) => paperById.get(id)?.kind === "question_paper";
    const subjectOfPaper = (id: string) => paperById.get(id)?.subject_id;

    const viewedQP = [...viewedIds].filter(isQP).length;
    const completedQP = [...doneIds].filter(isQP).length;
    const viewedSM = viewedIds.size - viewedQP;
    const completedSM = doneIds.size - completedQP;

    const qpDoneBySubject = new Map<string, number>();
    const smDoneBySubject = new Map<string, number>();
    const viewedBySubject = new Map<string, number>();
    for (const id of doneIds) {
      const subj = subjectOfPaper(id)!;
      const m = isQP(id) ? qpDoneBySubject : smDoneBySubject;
      m.set(subj, (m.get(subj) ?? 0) + 1);
    }
    for (const id of viewedIds) {
      const subj = subjectOfPaper(id)!;
      viewedBySubject.set(subj, (viewedBySubject.get(subj) ?? 0) + 1);
    }
    const inAllFive = (m: Map<string, number>, min: number) => fiveReady && fiveSubjects.every((subj) => (m.get(subj!) ?? 0) >= min);

    // Completion moments of this student's question papers (first time each was completed).
    const qpFirsts = [...firstByStudentPaper.entries()]
      .filter(([key]) => key.startsWith(`${s.id}|`) && isQP(key.split("|")[1]))
      .map(([key, v]) => ({ paper: key.split("|")[1], at: v.completed_at }));
    // Only papers still marked completed count towards counts & streaks.
    const stillDone = qpFirsts.filter((f) => doneIds.has(f.paper)).sort((a, b) => a.at.localeCompare(b.at));

    const eligible = new Set<string>();
    const status: Record<string, string> = {};
    const notHeldReason: Record<string, string> = {};
    const achievedAt: Record<string, string> = {};
    const give = (id: string, note?: string, at?: string) => {
      eligible.add(id);
      if (note) status[id] = note;
      if (at) achievedAt[id] = at;
    };

    // ---- Subject mastery (permanent, with an exam deadline)
    // The requirement: every PDF of the subject completed. With a deadline D:
    //  - the resource set is frozen at D: PDFs published before D and not deleted before D
    //    (later uploads never add requirements; later deletions never remove any);
    //  - completion state is read from the database-stamped history at min(now, D), so only
    //    completions recorded strictly BEFORE D count (at or after D is too late).
    const nowMs = input.now.getTime();
    const subjectProgress: StudentEval["subjectProgress"] = {};
    for (const acc of SUBJECT_ACCOLADES) {
      const subj = input.subjectOf[acc];
      if (!subj) continue;
      const deadline = input.deadlines?.[acc] ?? null;
      const D = deadline ? Date.parse(deadline) : null;
      const closed = D !== null && nowMs >= D;
      if (D === null || !input.publications) {
        // No deadline configured: the original rule (current PDFs, current status).
        const inSubject = input.papers.filter((p) => p.subject_id === subj);
        const done = inSubject.filter((p) => doneIds.has(p.id)).length;
        subjectProgress[acc] = { done, total: inSubject.length, deadline, closed: false };
        if (inSubject.length > 0 && done === inSubject.length) give(acc, `All ${inSubject.length} PDFs completed`);
        continue;
      }
      const cut = Math.min(nowMs, D);
      const set = input.publications.filter(
        (p) => p.subject_id === subj && Date.parse(p.published_at) < cut && (!p.deleted_at || Date.parse(p.deleted_at) >= cut),
      );
      let done = 0;
      let lastAt = "";
      for (const pub of set) {
        // Latest recorded event for this student and PDF before the cut-off.
        let state: { event: string; at: string } | null = null;
        for (const c of completionsInOrder) {
          if (c.student_id !== s.id || c.paper_id !== pub.paper_id) continue;
          if (Date.parse(c.completed_at) >= cut) continue;
          state = { event: c.event ?? "completed", at: c.completed_at };
        }
        if (state?.event === "completed") {
          done++;
          if (state.at > lastAt) lastAt = state.at;
        }
      }
      subjectProgress[acc] = { done, total: set.length, deadline, closed };
      if (set.length > 0 && done === set.length) give(acc, `All ${set.length} PDFs completed before the deadline`, lastAt || undefined);
      else
        notHeldReason[acc] = closed
          ? "Opportunity closed – subject examination deadline passed."
          : `${done}/${set.length} eligible PDFs completed`;
    }

    // ---- Completion milestones (permanent). Achievement time = when the Nth paper was completed.
    const milestone = (id: string, count: number) => {
      if (completedQP >= count) give(id, `${completedQP} question papers completed`, stillDone[count - 1]?.at);
    };
    milestone("first-steps", 1);
    milestone("getting-serious", 5);
    milestone("paper-crusher", 10);
    milestone("no-looking-back", 15);
    milestone("academic-machine", 20);
    if (inAllFive(qpDoneBySubject, 1)) give("all-rounder", "A question paper completed in every subject");
    if (allQP.length > 0 && allQP.every((p) => doneIds.has(p.id))) give("completionist", `All ${allQP.length} question papers completed`);

    // ---- Streaks. A "streak day" is an India-time calendar day on which the student completed
    // at least one question paper for the FIRST time (database-stamped completion log, so undo /
    // redo or several completions on one day never add extra days).
    // The CURRENT streak is temporary; the MILESTONE accolades (On Fire, Unstoppable) are
    // permanent and come from the best streak ever reached.
    const firstTimeAt = new Map<string, string>(); // day -> earliest first-completion moment that day
    for (const f of qpFirsts) {
      const d = istDate(f.at);
      if (!firstTimeAt.has(d) || f.at < firstTimeAt.get(d)!) firstTimeAt.set(d, f.at);
    }
    const days = new Set(firstTimeAt.keys());
    let streak = 0;
    const lastDay: string | null = days.has(today) ? today : days.has(yesterday) ? yesterday : null;
    for (let d = lastDay; d && days.has(d); d = addDays(d, -1)) streak++;
    // Best streak ever, and the moment each milestone was first reached.
    let best = 0;
    let run = 0;
    let prev: string | null = null;
    const milestoneAt: Record<number, string> = {};
    for (const d of [...days].sort()) {
      run = prev && addDays(prev, 1) === d ? run + 1 : 1;
      prev = d;
      best = Math.max(best, run);
      for (const need of [3, 7]) if (run === need && !milestoneAt[need]) milestoneAt[need] = firstTimeAt.get(d)!;
    }
    const streakNote = `Best streak: ${best} day${best === 1 ? "" : "s"} · current streak: ${streak} day${streak === 1 ? "" : "s"}`;
    for (const [id, need] of [["on-fire", 3], ["unstoppable", 7]] as const) {
      if (best >= need) give(id, streakNote, milestoneAt[need]);
      else notHeldReason[id] = `${streakNote} (needs ${need} days in a row)`;
    }

    // ---- Time-of-day & sprint (permanent), from the first completion of each question paper.
    const early = qpFirsts.filter((f) => istHour(f.at) >= 4 && istHour(f.at) < 8).sort((a, b) => a.at.localeCompare(b.at))[0];
    if (early) give("early-bird", undefined, early.at);
    const night = qpFirsts.filter((f) => istHour(f.at) >= 23 || istHour(f.at) < 4).sort((a, b) => a.at.localeCompare(b.at))[0];
    if (night) give("night-owl", undefined, night.at);
    const perDay = new Map<string, string[]>();
    for (const f of [...qpFirsts].sort((a, b) => a.at.localeCompare(b.at))) {
      const d = istDate(f.at);
      perDay.set(d, [...(perDay.get(d) ?? []), f.at]);
    }
    const sprintDay = [...perDay.entries()].filter(([, ats]) => ats.length >= 5).sort((a, b) => a[0].localeCompare(b[0]))[0];
    if (sprintDay) give("sprinter", `${sprintDay[1].length} papers on ${pretty(sprintDay[0])}`, sprintDay[1][4]);

    // ---- Trailblazer (permanent): first recorded completer of any question paper.
    const firsts = [...firstByPaper.entries()].filter(([paper, f]) => f.student_id === s.id && isQP(paper)).sort((a, b) => a[1].id - b[1].id);
    if (firsts.length) give("trailblazer", `First to complete ${firsts.length} paper${firsts.length === 1 ? "" : "s"}`, firsts[0][1].completed_at);

    // ---- Leaderboard accolades (dynamic). Nobody "leads" with zero activity.
    const me = rankOf.get(s.id)!;
    const active = me.viewed > 0;
    const rankNote = `Rank ${me.rank} of ${n}`;
    if (active && me.rank === 1) give("ahead-of-the-pack", rankNote);
    else notHeldReason["ahead-of-the-pack"] = active ? `Overtaken – now ${rankNote}` : "No papers viewed yet";
    if (active && me.rank <= 3) give("podium-finisher", rankNote);
    else notHeldReason["podium-finisher"] = active ? `Dropped out of the top 3 – now ${rankNote}` : "No papers viewed yet";

    // The Comeback: armed once outside the top 5; fires on reaching the top 3; held while in the top 3.
    let armed = input.comebackArmed.get(s.id) ?? false;
    const holdingComeback = input.activeNow.get(s.id)?.has("comeback") ?? false;
    if (holdingComeback) {
      if (me.rank <= 3 && active) give("comeback", rankNote);
      else notHeldReason.comeback = `Dropped out of the top 3 – now ${rankNote}`;
    } else if (armed && active && me.rank <= 3) {
      give("comeback", `Climbed from outside the top 5 to ${rankNote}`);
      armed = false;
    } else {
      notHeldReason.comeback = armed
        ? `Outside the top 5 earlier – reach the top 3 to earn it (now ${rankNote})`
        : `Must first be outside the top 5, then reach the top 3 (now ${rankNote})`;
    }
    if (me.rank > 5) armed = true;

    // ---- Exploration
    if (inAllFive(viewedBySubject, 1)) give("explorer", "Viewed PDFs in every subject");
    if (inAllFive(smDoneBySubject, 1)) give("scholar", "Study material completed in every subject");
    if (completedQP >= 10 && inAllFive(qpDoneBySubject, 1)) give("big-brain-energy");
    if (inAllFive(qpDoneBySubject, 3)) give("jack-of-all-trades");

    // ---- Special
    const totalDone = doneIds.size;
    if (totalDone >= 25) {
      const allFirsts = [...firstByStudentPaper.entries()]
        .filter(([key]) => key.startsWith(`${s.id}|`) && doneIds.has(key.split("|")[1]))
        .map(([, v]) => v.completed_at)
        .sort();
      give("dedicated-one", `${totalDone} PDFs completed`, allFirsts[24]);
    }
    const loyal = [...qpDoneBySubject.values()].some((c) => c >= 5);
    if (loyal) give("subject-loyalist");

    // ---- Just for fun (dynamic, percentage based; never divides by zero)
    if (viewedQP > 0) {
      const rate = (completedQP / viewedQP) * 100;
      const note = `${pct(rate)} of viewed question papers completed (${completedQP} of ${viewedQP})`;
      if (rate < 50) give("all-eyes-no-action", note);
      else notHeldReason["all-eyes-no-action"] = `Completion rate reached ${note}`;
    } else notHeldReason["all-eyes-no-action"] = "No question papers viewed yet";
    if (total > 0) {
      const rate = (viewedIds.size / total) * 100;
      const note = `Viewed ${pct(rate)} of all PDFs (${viewedIds.size} of ${total})`;
      if (rate < 30) give("insane-skill-issue", note);
      else notHeldReason["insane-skill-issue"] = `${note} – that's 30% or more`;
    } else notHeldReason["insane-skill-issue"] = "No PDFs on the portal yet";

    // ---- Accolades built on other accolades
    const ever = new Set([...(input.everEarned.get(s.id) ?? []), ...eligible]);
    if (SUBJECT_ACCOLADES.every((a) => ever.has(a))) {
      give("five-star-student", "All five subject accolades earned");
      ever.add("five-star-student");
    }
    ever.delete("collector");
    if (ever.size >= 10) give("collector", `${ever.size} different accolades earned`);

    byStudent.set(s.id, {
      rank: me.rank,
      eligible,
      status,
      notHeldReason,
      achievedAt,
      metrics: {
        viewedQP, completedQP, viewedSM, completedSM,
        viewedAll: viewedIds.size, completedAll: totalDone, streak, bestStreak: best,
      },
      comebackArmed: armed,
      subjectProgress,
    });
  }

  return { ranked, byStudent };
}
