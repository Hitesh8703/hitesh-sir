// Rules for the part 7 accolades (the ten added in Dec 2026). Pure code (no database access):
// tracking.ts records the facts, evaluate.ts calls evaluateElite, and every rule can be tested alone.
//
// Time: India Standard Time (UTC+5:30, no daylight saving) for calendar days and weeks.

import { rankStudents } from "@/lib/ranking";
import { activeTerm, type Expansion, type ExpansionTerm } from "./expansion";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const IST = 5.5 * HOUR;

export const ELITE_ACCOLADES = [
  "vanguard", "challenger", "pace-setter", "benchmark-breaker", "triple-crown",
  "full-spectrum-70", "clutch", "marathoner", "anchor", "strategist",
] as const;

export const RULES = {
  vanguardSlots: 3, vanguardPapers: 5, vanguardWindow: 24 * HOUR,
  challengerGap: 5, challengerHold: 48 * HOUR,
  paceDays: 10, paceSpan: 14,
  benchRatio: 1.5, benchMore: 10,
  crownSubjects: 3,
  spectrumTenths: 7, spectrumMinPapers: 3,
  clutchWindow: 12 * HOUR, clutchPapers: 5,
  marathonPapers: 15, marathonSubjects: 3, marathonWindow: 7 * DAY,
  anchorTop: 5, anchorWeeks: 4,
  strategistTop: 5, strategistTenths: 8,
} as const;

export type WeekRank = { term_id: string; week_start: string; student_id: string; rank: number; of_total: number; viewed: number };
export type Rivalry = { id: number; term_id: string; student_id: string; rival_id: string; gap: number; since: string; broken_at: string | null };
export type VanguardClaim = { term_id: string; slot: number; student_id: string; achieved_at: string };
export type TermCompletion = { term_id: string; student_id: string; completed: number; available: number };
export type Standing = { term_id: string; rank: number; student_id: string | null; viewed: number; completed: number };

export type Elite = {
  /** When these accolades were introduced (null: it begins with this pass). */
  startedAt: string | null;
  /** The previous tracking pass. The standings recorded then held until this pass. */
  trackedAt: string | null;
  weeks: WeekRank[];
  rivalries: Rivalry[];
  vanguard: VanguardClaim[];
  /** Completion frozen when each semester was finalized (only semesters finalized after introduction). */
  finals: TermCompletion[];
  /** Final standings of every finalized semester. */
  standings: Standing[];
};

type Publication = { paper_id: string; subject_id: string; published_at: string; deleted_at: string | null };
type Completion = { id: number; student_id: string; paper_id: string; completed_at: string; event?: "completed" | "uncompleted" };

const isDone = (c: Completion) => (c.event ?? "completed") === "completed";
const dayNo = (ms: number) => Math.floor((ms + IST) / DAY);
const dayStart = (d: number) => d * DAY - IST;
/** Day number of the Monday that starts the India-time week containing `ms` (day 0 was a Thursday). */
const mondayOf = (ms: number) => dayNo(ms) - ((dayNo(ms) + 3) % 7);
const dateOf = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
/** A stored date (YYYY-MM-DD) as a day number; tolerant of drivers that return a Date object. */
const dateText = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : new Date(v as Date).toISOString().slice(0, 10));
const dayOfDate = (s: unknown) => Math.round(Date.parse(`${dateText(s)}T00:00:00Z`) / DAY);
const termEnd = (t: ExpansionTerm) => Math.min(t.finalized_at ? Date.parse(t.finalized_at) : Infinity, t.ends_at ? Date.parse(t.ends_at) : Infinity);
const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Every student's genuine first completions, in the order the database recorded them. Undoing
 * and completing again never counts twice. Kept even if the PDF is later deleted: these
 * accolades are about what happened, and the publication log still knows the subject.
 */
export function firstCompletions(completions: Completion[]): Map<string, { paper: string; ms: number; at: string; id: number }[]> {
  const seen = new Set<string>();
  const out = new Map<string, { paper: string; ms: number; at: string; id: number }[]>();
  for (const c of [...completions].sort((a, b) => a.id - b.id)) {
    const key = `${c.student_id}|${c.paper_id}`;
    const ms = Date.parse(c.completed_at);
    if (!isDone(c) || seen.has(key) || Number.isNaN(ms)) continue;
    seen.add(key);
    out.set(c.student_id, [...(out.get(c.student_id) ?? []), { paper: c.paper_id, ms, at: c.completed_at, id: c.id }]);
  }
  return out;
}

// ------------------------------------------------------------------ recording

export type EliteChange = {
  weeks: WeekRank[];
  open: Omit<Rivalry, "id">[];
  broken: number[];
};

/**
 * Compares the leaderboard now with the one recorded at the previous pass. Changes nothing itself.
 * - Weekly snapshots: the standings recorded at the previous pass were still the standings at
 *   every Monday 00:00 (India time) since then, because any change starts a new pass. Only whole
 *   weeks inside the semester are recorded, and each week only once.
 * - Rivalries (The Challenger): a student who, through their own activity, moves above someone
 *   who was at least 5 places above them. Ends the moment they are below that rival again.
 */
export function trackElite(x: Expansion, e: Elite, students: { id: string; name: string }[], now: Date): EliteChange {
  const out: EliteChange = { weeks: [], open: [], broken: [] };
  const term = activeTerm(x);
  const t = now.getTime();
  if (!term || termEnd(term) <= t) return out;
  const members = new Set(x.enrolled);
  const active = new Set(students.map((s) => s.id));
  const before = x.states.filter((s) => s.term_id === term.id && s.rank != null && members.has(s.student_id) && active.has(s.student_id));

  if (e.trackedAt && before.length) {
    const last = Date.parse(e.trackedAt);
    const begun = Date.parse(term.begun_at!);
    const have = new Set(e.weeks.filter((w) => w.term_id === term.id).map((w) => dateText(w.week_start)));
    // Positions are renumbered among the students still here, in their recorded order.
    const order = [...before].sort((a, b) => a.rank! - b.rank!);
    for (let m = mondayOf(t); dayStart(m) > last && dayStart(m - 7) >= begun; m -= 7) {
      const week = dateOf(m - 7);
      if (have.has(week)) continue;
      order.forEach((s, i) => out.weeks.push({ term_id: term.id, week_start: week, student_id: s.student_id, rank: i + 1, of_total: order.length, viewed: s.viewed }));
    }
  }

  const ranked = rankStudents(students.filter((s) => members.has(s.id)), x.activity);
  const nowRank = new Map(ranked.map((r) => [r.id, r]));
  const old = new Map(before.map((s) => [s.student_id, s]));
  const open = e.rivalries.filter((r) => r.term_id === term.id && !r.broken_at);
  for (const r of open) {
    const a = nowRank.get(r.student_id);
    const b = nowRank.get(r.rival_id);
    if (!a || !b || a.rank > b.rank) out.broken.push(r.id);
  }
  const still = new Set(open.filter((r) => !out.broken.includes(r.id)).map((r) => `${r.student_id}|${r.rival_id}`));
  for (const a of ranked) {
    const oa = old.get(a.id);
    if (!oa || !(a.completed > oa.completed || a.viewed > oa.viewed)) continue; // their own activity
    for (const b of ranked) {
      const ob = old.get(b.id);
      if (!ob || b.id === a.id || ob.viewed === 0) continue;
      if (oa.rank! - ob.rank! >= RULES.challengerGap && a.rank < b.rank && !still.has(`${a.id}|${b.id}`)) {
        out.open.push({ term_id: term.id, student_id: a.id, rival_id: b.id, gap: oa.rank! - ob.rank!, since: now.toISOString(), broken_at: null });
      }
    }
  }
  return out;
}

/**
 * The Vanguard: students who have just completed their fifth PDF that was uploaded in the running
 * semester (after introduction), each within 24 hours of its upload. Returned in the order the
 * database recorded those fifth completions; the database itself hands out the three places.
 */
export function findVanguard(x: Expansion, e: Elite, students: { id: string }[], completions: Completion[], publications: Publication[], holders: Set<string>) {
  const term = activeTerm(x);
  if (!term || !e.startedAt) return [];
  const taken = e.vanguard.filter((v) => v.term_id === term.id);
  if (taken.length >= RULES.vanguardSlots) return [];
  const from = Math.max(Date.parse(term.begun_at!), Date.parse(e.startedAt));
  const end = termEnd(term);
  const uploaded = new Map<string, number>();
  for (const p of publications) {
    const at = Date.parse(p.published_at);
    if (at >= from && at < end) uploaded.set(p.paper_id, at);
  }
  const skip = new Set([...taken.map((v) => v.student_id), ...holders]);
  const members = new Set(x.enrolled);
  const active = new Set(students.map((s) => s.id));
  const count = new Map<string, number>();
  const out: { student_id: string; achieved_at: string; event: number }[] = [];
  for (const [student, list] of firstCompletions(completions)) {
    for (const f of list) {
      const up = uploaded.get(f.paper);
      // Upload and completion must both be real, in order, and within 24 hours.
      if (up === undefined || f.ms < up || f.ms - up > RULES.vanguardWindow || f.ms >= end) continue;
      const n = (count.get(student) ?? 0) + 1;
      count.set(student, n);
      if (n === RULES.vanguardPapers && !skip.has(student) && members.has(student) && active.has(student)) {
        out.push({ student_id: student, achieved_at: f.at, event: f.id });
      }
    }
  }
  return out.sort((a, b) => a.event - b.event).slice(0, RULES.vanguardSlots - taken.length);
}

// ------------------------------------------------------------------ one student

export type EliteStudent = {
  id: string;
  /** Subjects of the student's semester (archived ones already left out). */
  universe: string[];
  /** Every available PDF. */
  papers: { id: string; subject_id: string }[];
  done: Set<string>;
};

export type EliteVerdict = Record<string, { note: string; at?: string }>;

export function evaluateElite(x: Expansion, e: Elite, s: EliteStudent, firsts: { paper: string; ms: number; at: string }[], publications: Publication[], now: Date): EliteVerdict {
  const v: EliteVerdict = {};
  const give = (id: string, note: string, at?: number) => void (v[id] ??= { note, at: at === undefined ? undefined : iso(at) });
  const t = now.getTime();
  const termOf = new Map(x.terms.map((q) => [q.id, q]));

  // ---- The Vanguard (the place was claimed in the database during tracking)
  const claim = e.vanguard.find((c) => c.student_id === s.id);
  if (claim) give("vanguard", `One of the first ${RULES.vanguardSlots} in the semester (place ${claim.slot})`, Date.parse(claim.achieved_at));

  // ---- The Challenger: above the same rival, without a break, for 48 hours (inside the semester)
  for (const r of e.rivalries) {
    const term = termOf.get(r.term_id);
    if (r.student_id !== s.id || r.broken_at || !term) continue;
    const due = Date.parse(r.since) + RULES.challengerHold;
    if (due <= Math.min(t, termEnd(term))) {
      give("challenger", `Overtook a student ${r.gap} places above and stayed ahead for 2 days`, due);
      break;
    }
  }

  // ---- The Pace Setter: 10 different days inside any 14 consecutive days
  {
    const firstOnDay = new Map<number, number>();
    for (const f of firsts) if (!firstOnDay.has(dayNo(f.ms))) firstOnDay.set(dayNo(f.ms), f.ms);
    const days = [...firstOnDay.keys()].sort((a, b) => a - b);
    for (let j = 0, i = 0; j < days.length; j++) {
      while (days[j] - days[i] >= RULES.paceSpan) i++;
      if (j - i + 1 >= RULES.paceDays) {
        give("pace-setter", `New completions on ${RULES.paceDays} different days within ${RULES.paceSpan} days`, firstOnDay.get(days[j]));
        break;
      }
    }
  }

  // ---- Benchmark Breaker: this semester against the previous finalized one
  const term = activeTerm(x);
  if (term) {
    const prev = x.terms
      .filter((q) => q.finalized_at && q.begun_at && q.begun_at < term.begun_at!)
      .sort((a, b) => b.begun_at!.localeCompare(a.begun_at!))[0];
    const before = prev && e.standings.find((r) => r.term_id === prev.id && r.student_id === s.id);
    if (before) {
      const now_ = x.activity.filter((a) => a.student_id === s.id && a.status === "completed").length;
      if (now_ * 2 >= before.completed * 3 && now_ >= before.completed + RULES.benchMore) {
        give("benchmark-breaker", `${now_} papers this semester, up from ${before.completed}`);
      }
    }
  }

  // ---- Subject completion (today's PDFs of the student's semester)
  const bySubject = new Map<string, string[]>();
  for (const p of s.papers) bySubject.set(p.subject_id, [...(bySubject.get(p.subject_id) ?? []), p.id]);
  const share = (sub: string) => {
    const all = bySubject.get(sub) ?? [];
    return { all: all.length, done: all.filter((p) => s.done.has(p)).length };
  };
  const full = s.universe.filter((sub) => {
    const q = share(sub);
    return q.all > 0 && q.done === q.all;
  });
  if (full.length >= RULES.crownSubjects) give("triple-crown", `100% in ${full.length} subjects this semester`);

  const counted = s.universe.filter((sub) => share(sub).all >= RULES.spectrumMinPapers);
  if (counted.length && counted.every((sub) => share(sub).done * 10 >= share(sub).all * RULES.spectrumTenths)) {
    give("full-spectrum-70", `At least 70% in all ${counted.length} subject${counted.length === 1 ? "" : "s"} with ${RULES.spectrumMinPapers}+ PDFs`);
  }

  // ---- The Clutch: five new completions in the final 12 hours before a semester's official end
  for (const q of x.terms) {
    if (!q.ends_at || !q.begun_at) continue;
    const close = Date.parse(q.ends_at);
    const stop = Math.min(close, q.finalized_at ? Date.parse(q.finalized_at) : Infinity);
    const inside = firsts.filter((f) => f.ms >= close - RULES.clutchWindow && f.ms < stop);
    if (inside.length >= RULES.clutchPapers) {
      give("clutch", `${inside.length} new completions in the final 12 hours of a semester`, inside[RULES.clutchPapers - 1].ms);
      break;
    }
  }

  // ---- The Marathoner: 15 new completions across 3+ subjects inside any rolling 7 days
  {
    const subjectOf = new Map<string, string>();
    for (const p of publications) subjectOf.set(p.paper_id, p.subject_id);
    for (const p of s.papers) subjectOf.set(p.id, p.subject_id);
    for (let j = 0, i = 0; j < firsts.length; j++) {
      while (firsts[j].ms - firsts[i].ms >= RULES.marathonWindow) i++;
      const win = firsts.slice(i, j + 1);
      const subjects = new Set(win.map((f) => subjectOf.get(f.paper)).filter(Boolean));
      if (win.length >= RULES.marathonPapers && subjects.size >= RULES.marathonSubjects) {
        give("marathoner", `${win.length} new completions across ${subjects.size} subjects within 7 days`, firsts[j].ms);
        break;
      }
    }
  }

  // ---- The Anchor: top 5 in four weekly snapshots in a row (one semester)
  {
    const mine = e.weeks.filter((w) => w.student_id === s.id).sort((a, b) => a.term_id.localeCompare(b.term_id) || dayOfDate(a.week_start) - dayOfDate(b.week_start));
    let run = 0;
    let prev: WeekRank | null = null;
    for (const w of mine) {
      const good = w.rank <= RULES.anchorTop && w.viewed > 0;
      const next = !!prev && prev.term_id === w.term_id && dayOfDate(w.week_start) - dayOfDate(prev.week_start) === 7;
      run = good ? (next && run > 0 ? run + 1 : 1) : 0;
      prev = w;
      if (run >= RULES.anchorWeeks) {
        give("anchor", `Top ${RULES.anchorTop} for ${RULES.anchorWeeks} weeks in a row`, dayStart(dayOfDate(w.week_start) + 7));
        break;
      }
    }
  }

  // ---- The Strategist: top 5 in the final standings and 80% of everything, same semester
  for (const f of e.finals) {
    const q = termOf.get(f.term_id);
    if (f.student_id !== s.id || !q?.finalized_at || f.available <= 0) continue;
    const st = e.standings.find((r) => r.term_id === f.term_id && r.student_id === s.id);
    if (st && st.rank <= RULES.strategistTop && st.viewed > 0 && f.completed * 10 >= f.available * RULES.strategistTenths) {
      give("strategist", `Finished #${st.rank} with ${Math.floor((f.completed * 100) / f.available)}% completed`, Date.parse(q.finalized_at));
      break;
    }
  }
  return v;
}
