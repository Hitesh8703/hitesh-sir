// Rules for the part 8 accolades (the ten added in Dec 2026). Pure code (no database access):
// tracking.ts records The Final Blow claims, evaluate.ts calls evaluateLegends, and every rule
// can be tested alone. Server code only: it is never sent to a browser.
//
// Time: India Standard Time (UTC+5:30, no daylight saving) for hours, calendar days and weeks.
// "New completion" = the first time a student ever completed that PDF (undo + redo never counts
// twice), in the order the database recorded it. Kept even if the PDF is later deleted.

import type { Expansion, ExpansionTerm } from "./expansion";
import type { Standing } from "./elite";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const IST = 5.5 * HOUR;

export const LEGEND_ACCOLADES = [
  "momentum-shift", "dawn-patrol", "midnight-oil", "the-bridge", "timekeeper",
  "the-return", "equalizer", "unbroken-chain", "final-blow", "sovereign",
] as const;

/**
 * Accolades whose rule stays private: a student who has not earned one never receives its
 * description, rule or status (the database hides the definition too: accolades.rule_private).
 */
export const PRIVATE_RULE: ReadonlySet<string> = new Set(["final-blow"]);

export const LEGEND_RULES = {
  momentumWindow: 7 * DAY, momentumMin: 6, momentumFactor: 2,
  dawnFrom: 5, dawnTo: 8, dawnDays: 5,
  nightFrom: 22, nightTo: 5, nightPapers: 5, nightNights: 3,
  bridgeWindow: 24 * HOUR, bridgeSubjects: 5,
  keeperWeeks: 4,
  returnGap: 21 * DAY, returnWindow: 7 * DAY, returnPapers: 10,
  equalMin: 50, equalSpread: 10, equalSubjects: 2,
  chainDays: 7,
  finalBlowMin: 3,
  sovereignAccolades: 10,
} as const;

export type FinalBlowClaim = { subject_id: string; student_id: string | null; achieved_at: string };

type Publication = { paper_id: string; subject_id: string; published_at: string; deleted_at: string | null };
type Completion = { id: number; student_id: string; paper_id: string; completed_at: string; event?: "completed" | "uncompleted" };
export type First = { paper: string; ms: number; at: string };

const isDone = (c: Completion) => (c.event ?? "completed") === "completed";
const dayNo = (ms: number) => Math.floor((ms + IST) / DAY);
/** Hour of the day in India time (0-23). */
const hourOf = (ms: number) => Math.floor(((ms + IST) % DAY) / HOUR);
/** Day number of the Monday that starts the India-time week containing `ms` (day 0 was a Thursday). */
const mondayOf = (ms: number) => dayNo(ms) - ((dayNo(ms) + 3) % 7);
const termEnd = (t: ExpansionTerm) => Math.min(t.finalized_at ? Date.parse(t.finalized_at) : Infinity, t.ends_at ? Date.parse(t.ends_at) : Infinity);
const iso = (ms: number) => new Date(ms).toISOString();
const thereAt = (p: Publication, t: number) => Date.parse(p.published_at) <= t && (!p.deleted_at || Date.parse(p.deleted_at) > t);

// ------------------------------------------------------------------ The Final Blow (tracking)

/**
 * Subjects nobody has claimed yet: the completion log is replayed in database order. The winner is
 * the first student whose own completion took that subject to 100% (every PDF published in it at
 * that moment, at least 3), where that PDF was one they had never completed before. One student per
 * subject; the database's primary key settles it even if two passes ever overlapped.
 */
export function findFinalBlows(
  subjects: { id: string; archived_at: string | null }[],
  claims: FinalBlowClaim[],
  completions: Completion[],
  publications: Publication[],
): { subject_id: string; student_id: string; achieved_at: string }[] {
  const claimed = new Set(claims.map((c) => c.subject_id));
  const log = [...completions].sort((a, b) => a.id - b.id);
  const out: { subject_id: string; student_id: string; achieved_at: string }[] = [];
  for (const s of subjects) {
    if (claimed.has(s.id)) continue;
    const pubs = publications.filter((p) => p.subject_id === s.id);
    if (pubs.length < LEGEND_RULES.finalBlowMin) continue;
    const ids = new Set(pubs.map((p) => p.paper_id));
    const done = new Map<string, Set<string>>();
    const ever = new Set<string>();
    for (const c of log) {
      if (!ids.has(c.paper_id)) continue;
      const mine = done.get(c.student_id) ?? new Set<string>();
      done.set(c.student_id, mine);
      if (!isDone(c)) {
        mine.delete(c.paper_id);
        continue;
      }
      const key = `${c.student_id}|${c.paper_id}`;
      const genuine = !ever.has(key) && !mine.has(c.paper_id);
      ever.add(key);
      mine.add(c.paper_id);
      if (!genuine) continue;
      const t = Date.parse(c.completed_at);
      if (s.archived_at && Date.parse(s.archived_at) <= t) break;
      const there = pubs.filter((p) => thereAt(p, t));
      if (there.length >= LEGEND_RULES.finalBlowMin && there.some((p) => p.paper_id === c.paper_id) && there.every((p) => mine.has(p.paper_id))) {
        out.push({ subject_id: s.id, student_id: c.student_id, achieved_at: c.completed_at });
        break;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ one student

export type LegendStudent = {
  id: string;
  /** Subjects of the student's semester (archived ones already left out). */
  universe: string[];
  /** Every available PDF. */
  papers: { id: string; subject_id: string }[];
  done: Set<string>;
  /** Every completion event of this student (both kinds), in database order. */
  log: Completion[];
};

export type LegendVerdict = Record<string, { note: string; at?: string }>;

export function evaluateLegends(
  x: Expansion,
  s: LegendStudent,
  firsts: First[],
  publications: Publication[],
  now: Date,
): LegendVerdict {
  const v: LegendVerdict = {};
  const give = (id: string, note: string, at?: number) => void (v[id] ??= { note, at: at === undefined ? undefined : iso(at) });
  const R = LEGEND_RULES;
  const t = now.getTime();
  const past = firsts.filter((f) => f.ms <= t);

  // ---- Momentum Shift: a rolling 7 days with at least 6 new completions and at least twice the
  // 7 days before. The student must have been completing PDFs for the whole 14 days.
  if (past.length) {
    const since = past[0].ms;
    for (let j = 0; j < past.length; j++) {
      const end = past[j].ms;
      if (end - since < 2 * R.momentumWindow) continue;
      const now7 = past.filter((f) => f.ms > end - R.momentumWindow && f.ms <= end).length;
      const prev7 = past.filter((f) => f.ms > end - 2 * R.momentumWindow && f.ms <= end - R.momentumWindow).length;
      if (now7 >= R.momentumMin && now7 >= R.momentumFactor * prev7) {
        give("momentum-shift", `${now7} new completions in 7 days, after ${prev7} the week before`, end);
        break;
      }
    }
  }

  // ---- Dawn Patrol: new completions between 5:00 and 7:59 on 5 different days
  {
    const days = new Set<number>();
    for (const f of past) {
      const h = hourOf(f.ms);
      if (h < R.dawnFrom || h >= R.dawnTo) continue;
      days.add(dayNo(f.ms));
      if (days.size >= R.dawnDays) {
        give("dawn-patrol", `New completions before 8 AM on ${R.dawnDays} different days`, f.ms);
        break;
      }
    }
  }

  // ---- Midnight Oil: 5 new completions between 22:00 and 4:59, across at least 3 nights.
  // A night is named by the evening it starts on (1 AM belongs to the night before).
  {
    const nights = new Set<number>();
    let n = 0;
    for (const f of past) {
      const h = hourOf(f.ms);
      if (h < R.nightFrom && h >= R.nightTo) continue;
      n++;
      nights.add(h >= R.nightFrom ? dayNo(f.ms) : dayNo(f.ms) - 1);
      if (n >= R.nightPapers && nights.size >= R.nightNights) {
        give("midnight-oil", `${n} new completions late at night, over ${nights.size} nights`, f.ms);
        break;
      }
    }
  }

  const subjectOf = new Map<string, string>();
  for (const p of publications) subjectOf.set(p.paper_id, p.subject_id);
  for (const p of s.papers) subjectOf.set(p.id, p.subject_id);

  // ---- The Bridge: new completions in 5 different subjects within any rolling 24 hours
  for (let j = 0, i = 0; j < past.length; j++) {
    while (past[j].ms - past[i].ms >= R.bridgeWindow) i++;
    const subjects = new Set(past.slice(i, j + 1).map((f) => subjectOf.get(f.paper)).filter(Boolean));
    if (subjects.size >= R.bridgeSubjects) {
      give("the-bridge", `New completions in ${subjects.size} subjects within 24 hours`, past[j].ms);
      break;
    }
  }

  // ---- The Timekeeper: a new completion in each of 4 calendar weeks in a row (Monday to Sunday),
  // all of them inside the same semester while it was running.
  for (const q of [...x.terms].filter((q) => q.begun_at).sort((a, b) => a.begun_at!.localeCompare(b.begun_at!))) {
    const from = Date.parse(q.begun_at!), to = termEnd(q);
    const weeks = new Map<number, number>();
    for (const f of past) if (f.ms >= from && f.ms < to && !weeks.has(mondayOf(f.ms))) weeks.set(mondayOf(f.ms), f.ms);
    const list = [...weeks.keys()].sort((a, b) => a - b);
    let run = 0, hit: number | null = null;
    for (let k = 0; k < list.length && hit === null; k++) {
      run = k > 0 && list[k] - list[k - 1] === 7 ? run + 1 : 1;
      if (run >= R.keeperWeeks) hit = weeks.get(list[k])!;
    }
    if (hit !== null) {
      give("timekeeper", `New completions in ${R.keeperWeeks} weeks in a row in one semester`, hit);
      break;
    }
  }

  // ---- The Return: at least 21 days with no completion at all, then 10 new completions within
  // 7 days of the first completion back.
  {
    const done = s.log.filter((c) => isDone(c)).map((c) => Date.parse(c.completed_at)).filter((ms) => ms <= t);
    for (let k = 1; k < done.length; k++) {
      if (done[k] - done[k - 1] < R.returnGap) continue;
      const back = done[k];
      const run = past.filter((f) => f.ms >= back && f.ms < back + R.returnWindow);
      if (run.length >= R.returnPapers) {
        give("the-return", `Back after ${Math.floor((back - done[k - 1]) / DAY)} days away, then ${run.length} new completions in a week`, run[R.returnPapers - 1].ms);
        break;
      }
    }
  }

  // ---- The Equalizer (today's PDFs): every subject of the semester with at least one PDF at 50%
  // or more, and the highest and lowest no more than 10 percentage points apart. 2 subjects at least.
  {
    const all = new Map<string, number>(), done = new Map<string, number>();
    for (const p of s.papers) {
      all.set(p.subject_id, (all.get(p.subject_id) ?? 0) + 1);
      if (s.done.has(p.id)) done.set(p.subject_id, (done.get(p.subject_id) ?? 0) + 1);
    }
    const pct = s.universe.filter((sub) => (all.get(sub) ?? 0) > 0).map((sub) => ((done.get(sub) ?? 0) * 100) / all.get(sub)!);
    if (pct.length >= R.equalSubjects && Math.min(...pct) >= R.equalMin && Math.max(...pct) - Math.min(...pct) <= R.equalSpread) {
      give("equalizer", `${pct.length} subjects between ${Math.floor(Math.min(...pct))}% and ${Math.floor(Math.max(...pct))}%`);
    }
  }

  // ---- The Unbroken Chain: new completions on 7 calendar days in a row
  {
    const firstOnDay = new Map<number, number>();
    for (const f of past) if (!firstOnDay.has(dayNo(f.ms))) firstOnDay.set(dayNo(f.ms), f.ms);
    const days = [...firstOnDay.keys()].sort((a, b) => a - b);
    let run = 0;
    for (let k = 0; k < days.length; k++) {
      run = k > 0 && days[k] - days[k - 1] === 1 ? run + 1 : 1;
      if (run >= R.chainDays) {
        give("unbroken-chain", `New completions on ${R.chainDays} days in a row`, firstOnDay.get(days[k]));
        break;
      }
    }
  }

  // ---- The Final Blow (claimed in the database during tracking)
  const blow = x.finalBlows?.find((c) => c.student_id === s.id);
  if (blow) give("final-blow", "Took a subject to 100% first", Date.parse(blow.achieved_at));

  return v;
}

/**
 * The Sovereign: first in a finalized semester's standings, and at least 10 different permanent
 * accolades first earned while that semester ran (from its start to its end or finalization).
 * `earned` is the student's permanent accolades with the moment each was first earned.
 */
export function evaluateSovereign(x: Expansion, standings: Standing[], studentId: string, earned: { id: string; ms: number }[]): { note: string; at: string } | null {
  for (const q of [...x.terms].filter((q) => q.finalized_at && q.begun_at).sort((a, b) => a.begun_at!.localeCompare(b.begun_at!))) {
    const top = standings.find((r) => r.term_id === q.id && r.rank === 1);
    if (!top || top.student_id !== studentId || top.viewed <= 0) continue;
    const from = Date.parse(q.begun_at!), to = termEnd(q);
    const inside = new Set(earned.filter((e) => e.id !== "sovereign" && e.ms >= from && e.ms <= to).map((e) => e.id));
    if (inside.size >= LEGEND_RULES.sovereignAccolades) {
      return { note: `Finished #1 with ${inside.size} permanent accolades earned that semester`, at: iso(Date.parse(q.finalized_at!)) };
    }
  }
  return null;
}
