// Rules for the part 6 accolades. Pure code (no database access): evaluate.ts calls it with the
// records the server loaded, so every rule can be tested on its own.

import { rankStudents, type RankProgressRow } from "@/lib/ranking";
import type { Elite } from "./elite";
import type { FinalBlowClaim } from "./legends";

const DAY = 24 * 3600 * 1000;
const IST = 5.5 * 3600 * 1000;
const REIGN_MS = 7 * DAY;
const STANDING_DAYS = 14;
const NEW_SUBJECT_MIN = 3;

/** India-time calendar day number. */
const dayNo = (ms: number) => Math.floor((ms + IST) / DAY);

export type TermState = {
  term_id: string; student_id: string; rank: number | null; viewed: number; completed: number;
  saw_rankings_at: string | null; outside_at: string | null; bottom_at: string | null;
};
export type Reign = { term_id: string; student_id: string; since: string; until: string | null; usurped: boolean };
export type ExpansionTerm = { id: string; is_current: boolean; begun_at: string | null; ends_at: string | null; finalized_at: string | null };
type Publication = { paper_id: string; subject_id: string; published_at: string; deleted_at: string | null };
type Completion = { id: number; student_id: string; paper_id: string; completed_at: string; event?: "completed" | "uncompleted" };

export type Expansion = {
  /** When recording began (null: it begins with this pass). */
  startedAt: string | null;
  terms: ExpansionTerm[];
  enrolled: string[]; // current semester
  activity: RankProgressRow[]; // current semester, only subjects that count in it
  states: TermState[]; // current semester
  reigns: Reign[];
  champions: { term_id: string; student_id: string | null; viewed: number }[]; // final first places
  claims: { subject_id: string; student_id: string | null; achieved_at: string }[];
  subjects: { id: string; created_at: string; archived_at: string | null }[];
  /** Permanent, switched-on, not secret, not personal: what The Grand Collector asks for. */
  collectible: string[];
  /** Records behind the part 7 accolades (null before accolades-7.sql). */
  elite?: Elite | null;
  /** The Final Blow: one claim per subject (null before accolades-8.sql). */
  finalBlows?: FinalBlowClaim[] | null;
};

export const activeTerm = (x: Pick<Expansion, "terms">) => x.terms.find((t) => t.is_current && t.begun_at && !t.finalized_at) ?? null;

const isDone = (c: Completion) => (c.event ?? "completed") === "completed";
const thereAt = (p: Publication, t: number) => Date.parse(p.published_at) <= t && (!p.deleted_at || Date.parse(p.deleted_at) > t);

// ------------------------------------------------------------------ recording

export type TrackingChange = {
  states: TermState[];
  rankEvents: { term_id: string; student_id: string; from_rank: number | null; to_rank: number; of_total: number }[];
  reign: { term_id: string; from: string | null; to: string | null; usurped: boolean } | null;
};

/** Compares the semester leaderboard with the last recorded one. Changes nothing itself. */
export function trackTerm(x: Expansion, students: { id: string; name: string }[], now: Date): TrackingChange | null {
  const term = activeTerm(x);
  if (!term || (term.ends_at && Date.parse(term.ends_at) <= now.getTime())) return null;
  const members = new Set(x.enrolled);
  const ranked = rankStudents(students.filter((s) => members.has(s.id)), x.activity);
  const n = ranked.length;
  const before = new Map(x.states.filter((s) => s.term_id === term.id).map((s) => [s.student_id, s]));
  const podium = n > 3 && ranked.slice(0, 3).every((r) => r.viewed > 0);
  const bottom = Math.floor(n / 4);
  const at = now.toISOString();
  const states: TermState[] = [];
  const rankEvents: TrackingChange["rankEvents"] = [];
  for (const r of ranked) {
    const old = before.get(r.id);
    const outside = podium && r.rank > 3;
    const next: TermState = {
      term_id: term.id, student_id: r.id, rank: r.rank, viewed: r.viewed, completed: r.completed,
      saw_rankings_at: old?.saw_rankings_at ?? null,
      outside_at: old?.outside_at ?? (outside ? at : null),
      bottom_at: old?.bottom_at ?? (outside && r.rank > n - bottom ? at : null),
    };
    const same = old && old.rank === next.rank && old.viewed === next.viewed && old.completed === next.completed && old.outside_at === next.outside_at && old.bottom_at === next.bottom_at;
    if (!same) states.push(next);
    if (old?.rank !== r.rank) rankEvents.push({ term_id: term.id, student_id: r.id, from_rank: old?.rank ?? null, to_rank: r.rank, of_total: n });
  }

  const leader = ranked[0] && ranked[0].viewed > 0 ? ranked[0] : null;
  const open = x.reigns.find((r) => r.term_id === term.id && !r.until) ?? null;
  let reign: TrackingChange["reign"] = null;
  if ((leader?.id ?? null) !== (open?.student_id ?? null)) {
    // A takeover counts only if the new leader did something to get there and the old one is
    // still on the leaderboard, now behind them.
    const was = leader ? before.get(leader.id) : undefined;
    const earned = !!leader && (leader.completed > (was?.completed ?? 0) || leader.viewed > (was?.viewed ?? 0));
    const usurped = !!open && earned && ranked.some((r) => r.id === open.student_id) && now.getTime() - Date.parse(open.since) >= REIGN_MS;
    reign = { term_id: term.id, from: open?.student_id ?? null, to: leader?.id ?? null, usurped };
  }
  return { states, rankEvents, reign };
}

/** Winners of new subjects not claimed yet: the completion log is replayed in database order. */
export function findFirstBlood(x: Expansion, completions: Completion[], publications: Publication[]): { subject_id: string; student_id: string; achieved_at: string }[] {
  if (!x.startedAt) return [];
  const since = Date.parse(x.startedAt);
  const claimed = new Set(x.claims.map((c) => c.subject_id));
  const log = [...completions].sort((a, b) => a.id - b.id);
  const out: { subject_id: string; student_id: string; achieved_at: string }[] = [];
  for (const s of x.subjects) {
    if (claimed.has(s.id) || s.archived_at || Date.parse(s.created_at) < since) continue;
    const pubs = publications.filter((p) => p.subject_id === s.id);
    const ids = new Set(pubs.map((p) => p.paper_id));
    const done = new Map<string, Set<string>>();
    for (const c of log) {
      if (!ids.has(c.paper_id)) continue;
      const mine = done.get(c.student_id) ?? new Set<string>();
      done.set(c.student_id, mine);
      if (!isDone(c)) {
        mine.delete(c.paper_id);
        continue;
      }
      mine.add(c.paper_id);
      const there = pubs.filter((p) => thereAt(p, Date.parse(c.completed_at)));
      if (there.length >= NEW_SUBJECT_MIN && there.every((p) => mine.has(p.paper_id))) {
        out.push({ subject_id: s.id, student_id: c.student_id, achieved_at: c.completed_at });
        break;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ class-wide preparation

export type ClassFacts = {
  ranks: Map<string, { rank: number; viewed: number }>;
  of: number;
  state: Map<string, TermState>;
  usurpers: Set<string>;
  untouchable: Set<string>;
  repeat: Set<string>;
  standing: Map<string, string>; // student -> moment achieved
  claims: Map<string, string>; // student -> moment achieved
  newSubjects: Set<string>;
};

export function classFacts(x: Expansion, students: { id: string; name: string }[], completions: Completion[], now: Date): ClassFacts {
  const term = activeTerm(x);
  const members = new Set(x.enrolled);
  const ranked = term ? rankStudents(students.filter((s) => members.has(s.id)), x.activity) : [];
  const started = x.startedAt ? Date.parse(x.startedAt) : Infinity;
  const begun = x.terms.filter((t) => t.begun_at).sort((a, b) => a.begun_at!.localeCompare(b.begun_at!));
  const endOf = (t: ExpansionTerm) => Math.min(t.finalized_at ? Date.parse(t.finalized_at) : Infinity, t.ends_at ? Date.parse(t.ends_at) : Infinity);
  const champion = new Map(x.champions.filter((c) => c.student_id && c.viewed > 0).map((c) => [c.term_id, c.student_id!]));

  // Untouchable: a finished semester recorded from its very start, with exactly one reign that
  // was never given up before the end.
  const untouchable = new Set<string>();
  for (const t of begun) {
    if (!t.finalized_at || Date.parse(t.begun_at!) < started) continue;
    const reigns = x.reigns.filter((r) => r.term_id === t.id);
    if (reigns.length !== 1 || champion.get(t.id) !== reigns[0].student_id) continue;
    if (!reigns[0].until || Date.parse(reigns[0].until) >= endOf(t)) untouchable.add(reigns[0].student_id);
  }

  // Déjà Vu: neighbouring finished semesters, in the order they began.
  const repeat = new Set<string>();
  for (let i = 1; i < begun.length; i++) {
    const a = begun[i - 1].finalized_at ? champion.get(begun[i - 1].id) : undefined;
    const b = begun[i].finalized_at ? champion.get(begun[i].id) : undefined;
    if (a && a === b) repeat.add(a);
  }

  // Last Man Standing: whole India-time days, inside one semester, already over. A day counts
  // for a student when they complete a PDF they had never completed before.
  const standing = new Map<string, string>();
  const perDay = new Map<number, Set<string>>();
  const firstOn = new Map<string, string>(); // day|student -> first such moment that day
  const seen = new Set<string>();
  for (const c of [...completions].sort((a, b) => a.id - b.id)) {
    const key = `${c.student_id}|${c.paper_id}`;
    if (!isDone(c) || seen.has(key)) continue;
    seen.add(key);
    const d = dayNo(Date.parse(c.completed_at));
    perDay.set(d, (perDay.get(d) ?? new Set<string>()).add(c.student_id));
    if (!firstOn.has(`${d}|${c.student_id}`)) firstOn.set(`${d}|${c.student_id}`, c.completed_at);
  }
  if (students.length > 1) {
    for (const t of begun) {
      const last = Math.min(dayNo(now.getTime()), endOf(t) === Infinity ? Infinity : dayNo(endOf(t))) - 1;
      let run = 0;
      let who: string | null = null;
      for (let d = dayNo(Date.parse(t.begun_at!)) + 1; d <= last; d++) {
        const on = perDay.get(d);
        const only: string | null = on?.size === 1 ? [...on][0] : null;
        run = only === null ? 0 : only === who ? run + 1 : 1;
        who = only;
        if (who && run >= STANDING_DAYS && !standing.has(who)) standing.set(who, firstOn.get(`${d}|${who}`)!);
      }
    }
  }

  return {
    of: ranked.length,
    ranks: new Map(ranked.map((r) => [r.id, { rank: r.rank, viewed: r.viewed }])),
    state: new Map(term ? x.states.filter((s) => s.term_id === term.id).map((s) => [s.student_id, s]) : []),
    usurpers: new Set(x.reigns.filter((r) => r.usurped).map((r) => r.student_id)),
    untouchable,
    repeat,
    standing,
    claims: new Map(x.claims.filter((c) => c.student_id).map((c) => [c.student_id!, c.achieved_at])),
    newSubjects: new Set(x.subjects.filter((s) => Date.parse(s.created_at) >= started && !s.archived_at).map((s) => s.id)),
  };
}

// ------------------------------------------------------------------ one student

export type StudentFacts = {
  id: string;
  /** Subjects of the student's semester. */
  universe: string[];
  /** Every available PDF. */
  papers: { id: string; subject_id: string }[];
  viewed: Set<string>;
  done: Set<string>;
  /** First completion of each available PDF, oldest first. */
  firsts: { paper: string; at: string; ms: number }[];
  /** Subject deadlines that apply to this student. */
  deadlines: { subject_id: string; deadline: string }[];
};

export type Verdict = { give: Record<string, { note?: string; at?: string }>; not: Record<string, string> };

export function evaluateExpansion(x: Expansion, cf: ClassFacts, s: StudentFacts, completions: Completion[], publications: Publication[], now: Date): Verdict {
  const v: Verdict = { give: {}, not: {} };
  const give = (id: string, note?: string, at?: string) => void (v.give[id] = { note, at });
  const not = (id: string, why: string) => void (v.not[id] = why);
  const started = x.startedAt ? Date.parse(x.startedAt) : Infinity;
  const archived = new Set(x.subjects.filter((q) => q.archived_at).map((q) => q.id));
  const bySubject = new Map<string, string[]>();
  for (const p of s.papers) bySubject.set(p.subject_id, [...(bySubject.get(p.subject_id) ?? []), p.id]);
  const inSubject = (sub: string) => bySubject.get(sub) ?? [];

  // ---- Leaderboard
  const me = cf.ranks.get(s.id);
  const st = cf.state.get(s.id);
  if (me && st && me.viewed > 0 && me.rank <= 3) {
    if (st.outside_at && !st.saw_rankings_at) give("silent-king", `Reached rank ${me.rank} without opening Rankings`);
    if (st.bottom_at) give("resurrection", `From the bottom quarter to rank ${me.rank} of ${cf.of}`);
  }
  if (cf.usurpers.has(s.id)) give("usurper", "Ended a reign of at least 7 days");
  if (cf.untouchable.has(s.id)) give("untouchable", "First place for a whole semester");
  if (cf.repeat.has(s.id)) give("deja-vu", "First in two semesters in a row");
  if (cf.standing.has(s.id)) give("last-man-standing", `The only active student for ${STANDING_DAYS} days`, cf.standing.get(s.id));
  if (cf.claims.has(s.id)) give("first-blood", "First to complete a new subject", cf.claims.get(s.id));

  // ---- Against the Clock: the same frozen set and history as subject mastery, with every first
  // completion inside the last 24 hours. Deadlines from before recording began do not count.
  const log = completions.filter((c) => c.student_id === s.id).sort((a, b) => a.id - b.id);
  const firstEver = new Map<string, number>();
  for (const c of log) if (isDone(c) && !firstEver.has(c.paper_id)) firstEver.set(c.paper_id, Date.parse(c.completed_at));
  const stateAt = (paper: string, cut: number) => {
    let on = false;
    for (const c of log) if (c.paper_id === paper && Date.parse(c.completed_at) < cut) on = isDone(c);
    return on;
  };
  for (const d of s.deadlines) {
    const D = Date.parse(d.deadline);
    if (D < started || now.getTime() < D - DAY) continue;
    const cut = Math.min(now.getTime(), D);
    const set = publications.filter((p) => p.subject_id === d.subject_id && Date.parse(p.published_at) < cut && (!p.deleted_at || Date.parse(p.deleted_at) >= cut));
    const ok = set.every((p) => {
      const f = firstEver.get(p.paper_id);
      return f !== undefined && f >= D - DAY && f < D && stateAt(p.paper_id, cut);
    });
    if (set.length && ok) give("against-the-clock", `All ${set.length} PDFs in the final 24 hours`, new Date(Math.max(...set.map((p) => firstEver.get(p.paper_id)!))).toISOString());
  }

  // ---- Observer (dynamic)
  const watched = s.universe.filter((sub) => {
    const all = inSubject(sub);
    return all.length > 0 && all.every((p) => s.viewed.has(p) && !s.done.has(p));
  });
  if (watched.length) give("observer", `Viewed everything in ${watched.length} subject${watched.length === 1 ? "" : "s"}, completed nothing there`);
  else not("observer", "No subject is fully viewed with nothing completed");

  // ---- The Grand Completionist
  const open = s.papers.filter((p) => !archived.has(p.subject_id));
  if (open.length && open.every((p) => s.done.has(p.id))) give("grand-completionist", `All ${open.length} PDFs completed`);

  // ---- Perfect Record (dynamic)
  const left = [...s.viewed].filter((p) => !s.done.has(p)).length;
  if (s.viewed.size > 0 && left === 0) give("perfect-record", `All ${s.viewed.size} viewed PDFs completed`);
  else not("perfect-record", s.viewed.size ? `${left} viewed PDF${left === 1 ? " is" : "s are"} not completed` : "No PDFs viewed yet");

  // ---- Anomaly: 80% of what the subject held at that moment, inside a rolling 24 hours.
  {
    const subjectOf = new Map(s.papers.map((p) => [p.id, p.subject_id]));
    let best: number | null = null;
    for (const sub of bySubject.keys()) {
      const evs = s.firsts.filter((f) => subjectOf.get(f.paper) === sub);
      if (evs.length < 4) continue; // 80% of at least 5
      const pubs = publications.filter((p) => p.subject_id === sub);
      for (const e of evs) {
        const there = new Set(pubs.filter((p) => thereAt(p, e.ms)).map((p) => p.paper_id));
        const k = evs.filter((f) => f.ms <= e.ms && e.ms - f.ms <= DAY && there.has(f.paper)).length;
        if (there.size >= 5 && k * 10 >= there.size * 8 && (best === null || e.ms < best)) best = e.ms;
      }
    }
    if (best !== null) give("anomaly", "80% of a subject within 24 hours", new Date(best).toISOString());
  }

  // ---- Specialist
  for (const sub of s.universe) {
    const own = inSubject(sub);
    if (!own.length || !own.every((p) => s.done.has(p))) continue;
    const others = s.universe.filter((o) => o !== sub).flatMap(inSubject);
    const d = others.filter((p) => s.done.has(p)).length;
    if (d * 2 < others.length) give("specialist", `100% of one subject, ${d} of ${others.length} PDFs elsewhere`);
  }
  return v;
}

/** What The Grand Collector asks of one student. `applies`: not another semester's accolade. */
export function collectorSet(x: Expansion, cf: ClassFacts, universe: string[], applies: (id: string) => boolean): string[] {
  const skip = new Set(["grand-collector", "untouchable", "deja-vu"]);
  if (!universe.some((s) => cf.newSubjects.has(s))) skip.add("first-blood");
  return x.collectible.filter((id) => !skip.has(id) && applies(id));
}
