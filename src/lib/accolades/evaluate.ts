// Accolade rules: decides, from the portal's own records, which accolades each
// active student currently qualifies for. Pure code (no database access), so
// it is fully testable and is the single source of truth for every criterion.

import { rankStudents, type RankedStudent } from "@/lib/ranking";
import { classFacts, collectorSet, evaluateExpansion, type Expansion } from "./expansion";
import { ELITE_ACCOLADES, evaluateElite, firstCompletions } from "./elite";
import { LEGEND_ACCOLADES, evaluateLegends, evaluateSovereign } from "./legends";

/** The ten part 7 accolades are not asked for by The Grand Collector (its rule stays as it was). */
const ELITE = new Set<string>([...ELITE_ACCOLADES, ...LEGEND_ACCOLADES]);

export type PaperKind = "question_paper" | "study_material";

/** The original five subject-mastery accolades (kept for older callers and tests). */
export const SUBJECT_ACCOLADES = [
  "statistics-specialist",
  "accounts-ace",
  "macro-master",
  "people-person",
  "marketing-maven",
] as const;
export type SubjectAccoladeId = (typeof SUBJECT_ACCOLADES)[number];

/** The 16 accolades added in part 4 (48 in total). */
export const PART4_ACCOLADES = [
  "fresh-off-the-press", "perfect-ledger", "triple-threat", "full-spectrum", "rapid-response", "deep-end",
  "double-century", "subject-marathon", "early-adopter", "last-piece", "finisher", "subject-circuit",
  "comeback-reader", "ninety-club", "weekend-warrior", "full-circle-finisher",
] as const;

/** Category used by every subject-mastery accolade, including ones the admin creates later. */
export const MASTERY_CATEGORY = "Subject mastery";

export type EvalInput = {
  now: Date;
  students: { id: string; name: string }[]; // active students only
  papers: { id: string; subject_id: string; kind: PaperKind }[]; // every available PDF
  progress: {
    student_id: string; paper_id: string; status: "in_progress" | "completed"; updated_at: string;
    /** First time the student opened the PDF (server time). */
    first_viewed_at?: string;
  }[];
  /** Completion log (database-stamped, append-only); id order = order recorded by the server. */
  completions: { id: number; student_id: string; paper_id: string; completed_at: string; event?: "completed" | "uncompleted" }[];
  /** Subject-mastery deadlines (ISO time) per mastery accolade id; null/missing = no deadline. */
  deadlines?: Partial<Record<string, string | null>>;
  /** When each PDF was published / deleted (survives deletion). Missing = use current PDFs. */
  publications?: { paper_id: string; subject_id: string; published_at: string; deleted_at: string | null }[];
  /** Subject-mastery accolades: the subject and semester each belongs to. */
  mastery?: { id: string; subject_id: string | null; term_id: string | null }[];
  /** Older form of `mastery`: the five original accolades, no semesters. */
  subjectOf?: Partial<Record<string, string | null>>;
  /** Semesters, their subjects, archived subjects and each student's semester (all optional). */
  terms?: { id: string; is_current: boolean; closed_at: string | null }[];
  termSubjects?: { term_id: string; subject_id: string }[];
  subjects?: { id: string; archived_at: string | null }[];
  studentTerm?: Record<string, string | null>;
  /** Accolade types each student has EVER earned (for Five-Star and Collector). */
  everEarned: Map<string, Set<string>>;
  /** Currently active dynamic accolades (needed for The Comeback). */
  activeNow: Map<string, Set<string>>;
  /** Comeback memory: has the student been outside the top 5 since their last comeback? */
  comebackArmed: Map<string, boolean>;
  /** Switched-on accolade ids. Only these are awarded, so only these count for The Collector. */
  enabled?: Set<string>;
  /** Permanent accolades and when each student first earned them (for The Sovereign). */
  earnedAt?: Map<string, { id: string; at: string }[]>;
  /** Ids of permanent accolades. */
  permanent?: Set<string>;
  /** Records behind the part 6 accolades (absent: those are not evaluated). */
  expansion?: Expansion | null;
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
  /** Semester and subject set behind each "every subject" award (stored with permanent awards). */
  context: Record<string, { term: string | null; subjects: string[] }>;
  /** Accolades that do not apply to this student (e.g. another semester's mastery medal). */
  notApplicable: Set<string>;
};

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;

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

  // ---- Subject-mastery accolades (any number, each tied to a subject and a semester).
  const mastery =
    input.mastery ??
    Object.entries(input.subjectOf ?? {}).map(([id, subject_id]) => ({ id, subject_id: subject_id ?? null, term_id: null }));

  // ---- Each student's eligible subjects come from their semester, never a fixed list.
  // An archived subject leaves an OPEN semester; a CLOSED semester keeps its frozen set.
  // Without semester data (older database), the subjects linked to mastery accolades are used.
  const archivedAt = new Map((input.subjects ?? []).map((s) => [s.id, s.archived_at]));
  const termById = new Map((input.terms ?? []).map((t) => [t.id, t]));
  const currentTerm = (input.terms ?? []).find((t) => t.is_current) ?? null;
  const subjectsOfTerm = new Map<string, string[]>();
  for (const ts of input.termSubjects ?? []) subjectsOfTerm.set(ts.term_id, [...(subjectsOfTerm.get(ts.term_id) ?? []), ts.subject_id]);
  const legacyUniverse = (() => {
    const linked = [...new Set(mastery.map((m) => m.subject_id).filter((x): x is string => !!x))];
    return (linked.length ? linked : [...new Set(input.papers.map((p) => p.subject_id))]).filter((s) => !archivedAt.get(s));
  })();
  const universeCache = new Map<string, string[]>();
  const universeFor = (studentId: string): { termId: string | null; subjects: string[] } => {
    const termId = input.studentTerm?.[studentId] ?? currentTerm?.id ?? null;
    const term = termId ? termById.get(termId) : undefined;
    if (!term || !input.termSubjects) return { termId, subjects: legacyUniverse };
    if (!universeCache.has(term.id)) {
      const closedAt = term.closed_at ? Date.parse(term.closed_at) : null;
      universeCache.set(
        term.id,
        (subjectsOfTerm.get(term.id) ?? []).filter((sub) => {
          const a = archivedAt.get(sub);
          return !a || (closedAt !== null && Date.parse(a) > closedAt);
        }),
      );
    }
    return { termId: term.id, subjects: universeCache.get(term.id)! };
  };

  // PDFs available per subject and type. A subject only counts towards an "every subject"
  // rule once it has at least as many PDFs of the needed type as the rule asks for, so an
  // empty subject never blocks anyone (and joins automatically when PDFs are uploaded).
  type Need = "qp" | "sm" | "all";
  const available = new Map<string, Record<Need, number>>();
  for (const p of input.papers) {
    const c = available.get(p.subject_id) ?? { qp: 0, sm: 0, all: 0 };
    c[p.kind === "question_paper" ? "qp" : "sm"]++;
    c.all++;
    available.set(p.subject_id, c);
  }
  const required = (universe: string[], need: Need, min: number) => universe.filter((sub) => (available.get(sub)?.[need] ?? 0) >= min);
  const pubAt = new Map((input.publications ?? []).map((p) => [p.paper_id, Date.parse(p.published_at)]));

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
  // Per PDF: every student's first completion, in the order the database recorded them
  // (decides "first three" / "first five" deterministically, even for simultaneous clicks).
  const completersByPaper = new Map<string, string[]>();
  // Per student: the first completion of each PDF.
  const firstsOf = new Map<string, { paper: string; at: string; ms: number }[]>();
  const completionsInOrder = [...input.completions].sort((a, b) => a.id - b.id);
  for (const c of completionsInOrder) {
    if ((c.event ?? "completed") !== "completed" || !paperById.has(c.paper_id)) continue;
    const key = `${c.student_id}|${c.paper_id}`;
    if (!firstByStudentPaper.has(key)) {
      firstByStudentPaper.set(key, { id: c.id, completed_at: c.completed_at });
      completersByPaper.set(c.paper_id, [...(completersByPaper.get(c.paper_id) ?? []), c.student_id]);
      firstsOf.set(c.student_id, [...(firstsOf.get(c.student_id) ?? []), { paper: c.paper_id, at: c.completed_at, ms: Date.parse(c.completed_at) }]);
    }
    if (!firstByPaper.has(c.paper_id)) firstByPaper.set(c.paper_id, { id: c.id, student_id: c.student_id, completed_at: c.completed_at });
  }
  for (const list of firstsOf.values()) list.sort((a, b) => a.ms - b.ms);

  // ---- The Last Piece (portal-wide): replay the completion log in database order. The event
  // that brings the number of question papers nobody currently has completed from 1+ down to 0
  // (counting only papers already published at that moment) wins. Exactly one event can do that
  // each time full coverage is reached, so two students can never share the same final piece.
  const lastPieceOf = new Map<string, { paper: string; at: string }>();
  if (input.publications && allQP.length) {
    const qpIds = new Set(allQP.map((p) => p.id));
    const isOn = new Map<string, boolean>();
    const coverers = new Map<string, number>();
    const uncoveredAt = (t: number) =>
      allQP.filter((p) => (pubAt.get(p.id) ?? Infinity) <= t && (coverers.get(p.id) ?? 0) === 0).length;
    for (const c of completionsInOrder) {
      if (!qpIds.has(c.paper_id)) continue;
      const key = `${c.student_id}|${c.paper_id}`;
      const on = (c.event ?? "completed") === "completed";
      if ((isOn.get(key) ?? false) === on) continue;
      const t = Date.parse(c.completed_at);
      const before = uncoveredAt(t);
      isOn.set(key, on);
      coverers.set(c.paper_id, (coverers.get(c.paper_id) ?? 0) + (on ? 1 : -1));
      if (on && before > 0 && uncoveredAt(t) === 0 && !lastPieceOf.has(c.student_id)) {
        lastPieceOf.set(c.student_id, { paper: c.paper_id, at: c.completed_at });
      }
    }
  }

  const facts = input.expansion ? classFacts(input.expansion, input.students, input.completions, input.now) : null;
  const rawFirsts = input.expansion ? firstCompletions(input.completions) : null;
  const logOf = new Map<string, EvalInput["completions"]>();
  for (const c of completionsInOrder) logOf.set(c.student_id, [...(logOf.get(c.student_id) ?? []), c]);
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
    const { termId, subjects: universe } = universeFor(s.id);
    const context: StudentEval["context"] = {};
    const notApplicable = new Set<string>();
    /** Every eligible subject (that has at least `min` PDFs of the type) reaches `min` in `m`. */
    const covers = (m: Map<string, number>, need: Need, min: number, id?: string) => {
      const req = required(universe, need, min);
      const ok = req.length > 0 && req.every((subj) => (m.get(subj) ?? 0) >= min);
      if (ok && id) context[id] = { term: termId, subjects: req };
      return ok;
    };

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
    for (const m of mastery) {
      const acc = m.id;
      const subj = m.subject_id;
      if (!subj) continue;
      // Another semester's medal (or a subject archived from this semester) does not apply.
      if ((m.term_id && termId && m.term_id !== termId) || (input.termSubjects && !universe.includes(subj))) {
        notApplicable.add(acc);
        notHeldReason[acc] = "Not part of your semester";
        continue;
      }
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
    if (covers(qpDoneBySubject, "qp", 1, "all-rounder")) give("all-rounder", "A question paper completed in every subject");
    const myQP = allQP.filter((p) => universe.includes(p.subject_id));
    if (myQP.length > 0 && myQP.every((p) => doneIds.has(p.id))) {
      give("completionist", `All ${myQP.length} question papers completed`);
      context.completionist = { term: termId, subjects: [...new Set(myQP.map((p) => p.subject_id))] };
    }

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
    if (covers(viewedBySubject, "all", 1, "explorer")) give("explorer", "Viewed PDFs in every subject");
    if (covers(smDoneBySubject, "sm", 1, "scholar")) give("scholar", "Study material completed in every subject");
    if (completedQP >= 10 && covers(qpDoneBySubject, "qp", 1, "big-brain-energy")) give("big-brain-energy");
    if (covers(qpDoneBySubject, "qp", 3, "jack-of-all-trades")) give("jack-of-all-trades");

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

    // ================= The 16 accolades added in part 4 =================
    // Time-based rules use the FIRST recorded completion of each PDF (server time), so undo /
    // redo can never manufacture a second qualifying moment. "Within N" means at most N.
    const myFirsts = firstsOf.get(s.id) ?? [];
    const subjOf = (paper: string) => paperById.get(paper)!.subject_id;
    const qpFirstsT = myFirsts.filter((f) => isQP(f.paper));
    const nth = <T,>(list: T[], n: number) => list[n - 1];

    // Fresh Off the Press: one of the first three completers, within 24 h of publication.
    const placeOf = (paper: string) => (completersByPaper.get(paper) ?? []).indexOf(s.id);
    const sincePub = (f: { paper: string; ms: number }) => (pubAt.has(f.paper) ? f.ms - pubAt.get(f.paper)! : Infinity);
    const fresh = qpFirstsT.filter((f) => placeOf(f.paper) < 3 && sincePub(f) <= DAY_MS);
    if (fresh.length) give("fresh-off-the-press", `Among the first three on ${fresh.length} new paper${fresh.length === 1 ? "" : "s"}`, fresh[0].at);

    // The Rapid Response: a question paper completed within 60 minutes of publication.
    const rapid = qpFirstsT.find((f) => sincePub(f) <= HOUR_MS);
    if (rapid) give("rapid-response", `Completed ${Math.max(0, Math.round(sincePub(rapid) / 60000))} min after publication`, rapid.at);

    // The Early Adopter: five different PDFs where the student was among the first five
    // completers AND within 24 h of publication.
    const adopted = myFirsts.filter((f) => placeOf(f.paper) < 5 && sincePub(f) <= DAY_MS);
    if (adopted.length >= 5) give("early-adopter", `Early on ${adopted.length} new PDFs`, nth(adopted, 5).at);
    else notHeldReason["early-adopter"] = `${adopted.length}/5 new PDFs completed early`;

    // The Last Piece (portal-wide, see above).
    const piece = lastPieceOf.get(s.id);
    if (piece) give("last-piece", "Completed the last uncovered question paper", piece.at);

    // Triple Threat: question papers from three different eligible subjects on one India-time day.
    {
      const daySubjects = new Map<string, Set<string>>();
      for (const f of qpFirstsT) {
        const subj = subjOf(f.paper);
        if (!universe.includes(subj)) continue;
        const d = istDate(f.at);
        const set = daySubjects.get(d) ?? new Set<string>();
        set.add(subj);
        daySubjects.set(d, set);
        if (set.size === 3) {
          give("triple-threat", `Three subjects on ${pretty(d)}`, f.at);
          break;
        }
      }
    }

    // The Subject Marathon: five question papers of one subject inside a rolling 24 hours.
    {
      const bySubj = new Map<string, number[]>();
      for (const f of qpFirstsT) bySubj.set(subjOf(f.paper), [...(bySubj.get(subjOf(f.paper)) ?? []), f.ms]);
      let best: number | null = null;
      for (const times of bySubj.values()) {
        for (let i = 4; i < times.length; i++) {
          if (times[i] - times[i - 4] <= DAY_MS && (best === null || times[i] < best)) best = times[i];
        }
      }
      if (best !== null) give("subject-marathon", "Five papers in one subject within 24 hours", new Date(best).toISOString());
    }

    // The Subject Circuit: a question paper in EVERY eligible subject inside a rolling 24 hours.
    {
      const req = required(universe, "qp", 1);
      const evs = qpFirstsT.filter((f) => req.includes(subjOf(f.paper)));
      const count = new Map<string, number>();
      let left = 0;
      for (let right = 0; right < evs.length && req.length; right++) {
        const sr = subjOf(evs[right].paper);
        count.set(sr, (count.get(sr) ?? 0) + 1);
        while (evs[right].ms - evs[left].ms > DAY_MS) {
          const sl = subjOf(evs[left].paper);
          const c = count.get(sl)! - 1;
          if (c) count.set(sl, c);
          else count.delete(sl);
          left++;
        }
        if (count.size === req.length) {
          give("subject-circuit", `All ${req.length} subjects within 24 hours`, evs[right].at);
          context["subject-circuit"] = { term: termId, subjects: req };
          break;
        }
      }
    }

    // The Weekend Warrior: eight different PDFs in one Saturday–Sunday (India time).
    {
      const perWeekend = new Map<string, number>();
      for (const f of myFirsts) {
        const d = istDate(f.at);
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay(); // 6 = Saturday, 0 = Sunday
        if (dow !== 6 && dow !== 0) continue;
        const saturday = dow === 6 ? d : addDays(d, -1);
        const n = (perWeekend.get(saturday) ?? 0) + 1;
        perWeekend.set(saturday, n);
        if (n === 8) {
          give("weekend-warrior", `Eight PDFs on the weekend of ${pretty(saturday)}`, f.at);
          break;
        }
      }
    }

    // The Comeback Reader: five PDFs opened, then left unfinished for at least seven full
    // calendar days (India time) before being completed. Uses the recorded first-view time only.
    {
      const viewedAt = new Map(mine.filter((p) => p.first_viewed_at).map((p) => [p.paper_id, p.first_viewed_at!]));
      const late = myFirsts.filter((f) => {
        const v = viewedAt.get(f.paper);
        if (!v) return false;
        const gapDays = (Date.parse(istDate(f.at)) - Date.parse(istDate(v))) / DAY_MS - 1; // whole days in between
        return gapDays >= 7;
      });
      if (late.length >= 5) give("comeback-reader", `${late.length} PDFs finished after a week or more`, nth(late, 5).at);
      else notHeldReason["comeback-reader"] = `${late.length}/5 PDFs finished after a week or more`;
    }

    // The Deep End: 10 study materials completed, across at least three eligible subjects
    // (or every eligible subject that has study material, if fewer than three have any).
    {
      const smDone = [...doneIds].filter((id) => !isQP(id));
      const smSubjects = new Set(smDone.map(subjOf).filter((x) => universe.includes(x)));
      const need = Math.max(1, Math.min(3, required(universe, "sm", 1).length));
      if (smDone.length >= 10 && smSubjects.size >= need) {
        const at = myFirsts.filter((f) => !isQP(f.paper) && doneIds.has(f.paper));
        give("deep-end", `${smDone.length} study materials across ${smSubjects.size} subjects`, nth(at, 10)?.at);
        context["deep-end"] = { term: termId, subjects: [...smSubjects] };
      }
    }

    // The Double Century: 50 different PDFs completed.
    if (doneIds.size >= 50) {
      const at = myFirsts.filter((f) => doneIds.has(f.paper));
      give("double-century", `${doneIds.size} PDFs completed`, nth(at, 50)?.at);
    }

    // The Full Spectrum: a question paper AND a study material in every eligible subject
    // (each part only for subjects that have that type of PDF).
    {
      const qpReq = required(universe, "qp", 1);
      const smReq = required(universe, "sm", 1);
      if (
        qpReq.length + smReq.length > 0 &&
        qpReq.every((x) => (qpDoneBySubject.get(x) ?? 0) >= 1) &&
        smReq.every((x) => (smDoneBySubject.get(x) ?? 0) >= 1)
      ) {
        give("full-spectrum", "Question paper and study material in every subject");
        context["full-spectrum"] = { term: termId, subjects: [...new Set([...qpReq, ...smReq])] };
      }
    }

    // ---- Completion efficiency (dynamic). One shared accounting: unique PDFs that still exist;
    // viewed = opened at least once; completed is always a subset of viewed. Integer maths, so
    // 89.99% is below 90% and nothing ever divides by zero.
    const viewedN = viewedIds.size;
    const doneN = doneIds.size;
    const effNote = viewedN ? `${pct((doneN / viewedN) * 100)} of viewed PDFs completed (${doneN} of ${viewedN})` : "No PDFs viewed yet";
    if (viewedN > 0 && doneN === viewedN) give("perfect-ledger", effNote);
    else notHeldReason["perfect-ledger"] = viewedN ? `${effNote} – needs 100%` : effNote;
    if (viewedN > 0 && doneN * 10 >= viewedN * 9) give("finisher", effNote);
    else notHeldReason.finisher = viewedN ? `${effNote} – needs 90%` : effNote;

    const doneBySubject = new Map<string, number>();
    for (const id of doneIds) doneBySubject.set(subjOf(id), (doneBySubject.get(subjOf(id)) ?? 0) + 1);
    const subjStat = (x: string) => ({ v: viewedBySubject.get(x) ?? 0, d: doneBySubject.get(x) ?? 0 });
    {
      // The 90 Club: EVERY eligible subject (that has 5+ PDFs) separately: 5+ viewed and 90%+.
      const req = required(universe, "all", 5);
      const failing = req.filter((x) => {
        const { v, d } = subjStat(x);
        return v < 5 || d * 10 < v * 9;
      });
      if (req.length > 0 && failing.length === 0) {
        give("ninety-club", `90%+ in all ${req.length} subjects`);
        context["ninety-club"] = { term: termId, subjects: req };
      } else notHeldReason["ninety-club"] = req.length ? `${req.length - failing.length}/${req.length} subjects at 90%+ with 5+ viewed` : "No subject has enough PDFs yet";
    }
    {
      // The Full-Circle Finisher: at least three eligible subjects at 100% with 5+ viewed each.
      const perfect = universe.filter((x) => {
        const { v, d } = subjStat(x);
        return v >= 5 && d === v;
      });
      if (perfect.length >= 3) give("full-circle-finisher", `100% in ${perfect.length} subjects`);
      else notHeldReason["full-circle-finisher"] = `${perfect.length}/3 subjects at 100% with 5+ viewed`;
    }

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

    // ================= The accolades added in part 6 (rules in expansion.ts) =================
    if (input.expansion && facts) {
      const verdict = evaluateExpansion(
        input.expansion,
        facts,
        {
          id: s.id, universe, papers: input.papers, viewed: viewedIds, done: doneIds, firsts: myFirsts,
          deadlines: mastery.flatMap((m) => {
            const deadline = input.deadlines?.[m.id];
            return m.subject_id && deadline && !notApplicable.has(m.id) ? [{ subject_id: m.subject_id, deadline }] : [];
          }),
        },
        input.completions,
        input.publications ?? [],
        input.now,
      );
      for (const [id, g] of Object.entries(verdict.give)) give(id, g.note, g.at);
      Object.assign(notHeldReason, verdict.not);
    }

    // ================= The accolades added in part 7 (rules in elite.ts) =================
    if (input.expansion?.elite && rawFirsts) {
      const firsts = [...(rawFirsts.get(s.id) ?? [])].sort((a, b) => a.ms - b.ms || a.id - b.id);
      const verdict = evaluateElite(input.expansion, input.expansion.elite, { id: s.id, universe, papers: input.papers, done: doneIds }, firsts, input.publications ?? [], input.now);
      for (const [id, g] of Object.entries(verdict)) give(id, g.note, g.at);
    }

    // ================= The accolades added in part 8 (rules in legends.ts) =================
    if (input.expansion && rawFirsts) {
      const firsts = [...(rawFirsts.get(s.id) ?? [])].sort((a, b) => a.ms - b.ms || a.id - b.id);
      const verdict = evaluateLegends(input.expansion, { id: s.id, universe, papers: input.papers, done: doneIds, log: logOf.get(s.id) ?? [] }, firsts, input.publications ?? [], input.now);
      for (const [id, g] of Object.entries(verdict)) give(id, g.note, g.at);
    }

    // ---- Accolades built on other accolades
    // Only switched-on accolades are ever awarded, so only they count here.
    const ever = new Set([...(input.everEarned.get(s.id) ?? []), ...[...eligible].filter((id) => !input.enabled || input.enabled.has(id))]);
    // Five-Star: every mastery medal of the student's semester whose subject has PDFs to master.
    const myMastery = mastery.filter((m) => !notApplicable.has(m.id) && m.subject_id && (subjectProgress[m.id]?.total ?? 0) > 0);
    if (myMastery.length > 0 && myMastery.every((m) => ever.has(m.id))) {
      give("five-star-student", `All ${myMastery.length} subject accolades earned`);
      context["five-star-student"] = { term: termId, subjects: myMastery.map((m) => m.subject_id!) };
      ever.add("five-star-student");
    }
    ever.delete("collector");
    if (ever.size >= 10) {
      give("collector", `${ever.size} different accolades earned`);
      if (!input.enabled || input.enabled.has("collector")) ever.add("collector");
    }
    if (input.expansion && facts) {
      const wanted = collectorSet(input.expansion, facts, universe, (id) => !notApplicable.has(id) && !ELITE.has(id));
      if (wanted.length > 0 && wanted.every((id) => ever.has(id) || (id === "collector" && input.everEarned.get(s.id)?.has(id)))) {
        give("grand-collector", `All ${wanted.length} permanent accolades earned`);
        context["grand-collector"] = { term: termId, subjects: universe };
      }
    }

    // ---- The Sovereign (part 8): counts every permanent accolade, including ones given above.
    if (input.expansion?.elite && input.permanent) {
      const earned = (input.earnedAt?.get(s.id) ?? []).map((e) => ({ id: e.id, ms: Date.parse(e.at) }));
      for (const id of eligible) {
        if (input.permanent.has(id) && (!input.enabled || input.enabled.has(id))) earned.push({ id, ms: Date.parse(achievedAt[id] ?? input.now.toISOString()) });
      }
      const crown = evaluateSovereign(input.expansion, input.expansion.elite.standings, s.id, earned);
      if (crown) give("sovereign", crown.note, crown.at);
    }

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
      context,
      notApplicable,
    });
  }

  return { ranked, byStudent };
}
