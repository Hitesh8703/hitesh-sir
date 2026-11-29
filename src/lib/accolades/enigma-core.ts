// The Enigma — pure logic (no database, no keys). Each student gets their own hidden
// "path": a short sequence of ordinary portal actions, done in order within a time window.
// Which path a student has is stored only encrypted (see enigma.ts); this file only knows
// how to generate a path, check it is still possible, and recognise when it is completed.

/** Something a student genuinely did, recorded by trusted server code. */
export type EnigmaEvent =
  | { k: "open"; p: string; s: string; t: number } // opened a PDF (paper p, subject s)
  | { k: "download"; p: string; s: string; t: number } // downloaded a PDF
  | { k: "badge"; a: string; o: string; t: number } // opened accolade a on student o's profile / leaderboard row
  | { k: "visit"; o: string; t: number }; // opened student o's accolade collection

export type Step =
  | { k: "open"; p: string }
  | { k: "openSubject"; s: string }
  | { k: "openAtHour"; s: string; h: number }
  | { k: "download"; p: string }
  | { k: "badgeSelf"; a: string }
  | { k: "badgeOther"; a: string }
  | { k: "badgeOf"; a: string; o: string }
  | { k: "visit"; o: string }
  | { k: "visitSelf" };

export type Condition = { v: 1; steps: Step[]; windowMin: number };

export type World = {
  self: string;
  papers: { id: string; subject_id: string }[];
  /** Other active students (never the student themself). */
  others: string[];
  /** Ordinary (non-secret, switched-on) accolades that can be opened on any profile. */
  accolades: string[];
};

const IST_MS = 5.5 * 3600 * 1000;
const istHour = (t: number) => new Date(t + IST_MS).getUTCHours();

/** Stable text form, used for duplicate detection (two students never share a path). */
export function canonical(c: Condition): string {
  return JSON.stringify({ v: c.v, w: c.windowMin, s: c.steps.map((s) => Object.entries(s).sort()) });
}

/** The kinds of steps in order, e.g. "visit>open" — used to vary paths between students. */
export function signature(c: Condition): string {
  return c.steps.map((s) => s.k).join(">");
}

/** Is every paper / student / accolade the path needs still available? */
export function isAchievable(c: Condition, w: World): boolean {
  const paper = new Set(w.papers.map((p) => p.id));
  const subject = new Set(w.papers.map((p) => p.subject_id));
  const other = new Set(w.others);
  const acc = new Set(w.accolades);
  return c.steps.length >= 2 && c.steps.every((s) => {
    switch (s.k) {
      case "open":
      case "download":
        return paper.has(s.p);
      case "openSubject":
      case "openAtHour":
        return subject.has(s.s);
      case "badgeSelf":
      case "badgeOther":
        return acc.has(s.a) && (s.k === "badgeSelf" || other.size > 0);
      case "badgeOf":
        return acc.has(s.a) && other.has(s.o);
      case "visit":
        return other.has(s.o);
      case "visitSelf":
        return true;
    }
  });
}

type Rng = () => number; // uniform [0, 1)
const pick = <T,>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length)];

function randomStep(rng: Rng, w: World): Step | null {
  const subjects = [...new Set(w.papers.map((p) => p.subject_id))];
  const kinds: Step["k"][] = ["open", "openSubject", "openAtHour", "download", "badgeSelf", "badgeOther", "badgeOf", "visit", "visitSelf"];
  const k = pick(rng, kinds);
  switch (k) {
    case "open":
    case "download":
      return w.papers.length ? { k, p: pick(rng, w.papers).id } : null;
    case "openSubject":
      return subjects.length ? { k, s: pick(rng, subjects) } : null;
    case "openAtHour":
      return subjects.length ? { k, s: pick(rng, subjects), h: 8 + Math.floor(rng() * 14) } : null; // 8 AM – 9 PM India time
    case "badgeSelf":
      return w.accolades.length ? { k, a: pick(rng, w.accolades) } : null;
    case "badgeOther":
      return w.accolades.length && w.others.length ? { k, a: pick(rng, w.accolades) } : null;
    case "badgeOf":
      return w.accolades.length && w.others.length ? { k, a: pick(rng, w.accolades), o: pick(rng, w.others) } : null;
    case "visit":
      return w.others.length ? { k, o: pick(rng, w.others) } : null;
    case "visitSelf":
      return { k };
  }
}

/**
 * Creates a new path that is achievable now, not used by anyone else (by exact text),
 * and — where possible — made of a different kind of step sequence than other students'.
 */
export function generateCondition(rng: Rng, w: World, usedCanonical: Set<string>, usedSignatures: Set<string>): Condition | null {
  let fallback: Condition | null = null;
  for (let attempt = 0; attempt < 500; attempt++) {
    const length = rng() < 0.55 ? 2 : 3;
    const steps: Step[] = [];
    while (steps.length < length) {
      const s = randomStep(rng, w);
      if (!s) continue;
      const prev = steps.at(-1);
      if (prev && prev.k === s.k) continue; // no two steps of the same kind in a row
      if (s.k === "visitSelf" && steps.some((x) => x.k === "visitSelf")) continue;
      steps.push(s);
    }
    const c: Condition = { v: 1, steps, windowMin: pick(rng, [15, 20, 30]) };
    if (!isAchievable(c, w) || usedCanonical.has(canonical(c))) continue;
    if (!usedSignatures.has(signature(c))) return c;
    fallback ??= c;
  }
  return fallback;
}

function stepMatches(step: Step, e: EnigmaEvent, self: string): boolean {
  switch (step.k) {
    case "open":
      return e.k === "open" && e.p === step.p;
    case "openSubject":
      return e.k === "open" && e.s === step.s;
    case "openAtHour":
      return e.k === "open" && e.s === step.s && istHour(e.t) === step.h;
    case "download":
      return e.k === "download" && e.p === step.p;
    case "badgeSelf":
      return e.k === "badge" && e.a === step.a && e.o === self;
    case "badgeOther":
      return e.k === "badge" && e.a === step.a && e.o !== self;
    case "badgeOf":
      return e.k === "badge" && e.a === step.a && e.o === step.o;
    case "visit":
      return e.k === "visit" && e.o === step.o;
    case "visitSelf":
      return e.k === "visit" && e.o === self;
  }
}

/**
 * True when the NEWEST event completes the path: it matches the last step, and earlier
 * events match the earlier steps in order, all within the time window.
 */
export function completesCondition(c: Condition, events: EnigmaEvent[], self: string): boolean {
  if (events.length === 0) return false;
  const sorted = [...events].sort((a, b) => a.t - b.t);
  const latest = sorted.at(-1)!;
  if (!stepMatches(c.steps.at(-1)!, latest, self)) return false;
  const earliestAllowed = latest.t - c.windowMin * 60_000;
  let need = c.steps.length - 2;
  for (let i = sorted.length - 2; i >= 0 && need >= 0; i--) {
    const e = sorted[i];
    if (e.t < earliestAllowed) break;
    if (stepMatches(c.steps[need], e, self)) need--;
  }
  return need < 0;
}
