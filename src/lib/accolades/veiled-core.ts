// Matching of private rules. Pure code; it contains no rule: each one is stored encrypted.

export type VeiledRule = {
  /** Which kind of event the steps are made of. */
  k: string;
  /** Number of steps. */
  n: number;
  /** Steps are chosen and ordered per semester, or per student. */
  per: "term" | "student";
  salt: string;
  /** What to choose from (absent: the semester's subjects that have PDFs). */
  from?: string[];
  /** Event kinds that break a sequence. */
  forbid: string[];
  windowMs?: number;
  /** Repeating the step just made does not break the sequence. */
  repeat: boolean;
};
export type Signal = { k: string; o: string; t: number };

/** True when the events contain the steps as one unbroken sequence. */
export function matches(rule: Pick<VeiledRule, "k" | "forbid" | "windowMs" | "repeat">, steps: string[], events: Signal[]): boolean {
  if (!steps.length) return false;
  let i = 0;
  let from = 0;
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    if (rule.forbid.includes(e.k)) i = 0;
    if (e.k !== rule.k) continue;
    if (i > 0 && rule.windowMs && e.t - from > rule.windowMs) i = 0;
    if (i > 0 && e.o !== steps[i]) {
      if (rule.repeat && e.o === steps[i - 1]) continue;
      i = 0;
    }
    if (e.o !== steps[i]) continue;
    if (i === 0) from = e.t;
    if (++i === steps.length) return true;
  }
  return false;
}
