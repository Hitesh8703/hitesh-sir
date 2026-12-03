import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "./enigma";
import type { EvalInput } from "./evaluate";
import { activeTerm } from "./expansion";
import { matches, type Signal, type VeiledRule } from "./veiled-core";

/*
 * Private accolades. Their rules live only in the database, encrypted with a key derived from
 * the server's secret (never stored there). Nothing here logs or returns a rule.
 */

type Db = ReturnType<typeof createAdminClient>;

function order(salt: string, scope: string, from: string[]) {
  const key = (o: string) => createHmac("sha256", salt).update(`${scope}|${o}`).digest("hex");
  return from.map((o) => [key(o), o]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
}

async function loadRules(db: Db): Promise<{ id: string; rule: VeiledRule }[]> {
  const { data, error } = await db.from("accolade_veiled").select("accolade_id, rule_cipher, accolades!inner(is_enabled)").eq("accolades.is_enabled", true);
  if (error) return [];
  return (data as unknown as { accolade_id: string; rule_cipher: string }[]).flatMap((r) => {
    const rule = decrypt<VeiledRule>(r.rule_cipher);
    return rule ? [{ id: r.accolade_id, rule }] : [];
  });
}

async function award(db: Db, studentId: string, id: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { error } = await db.from("student_accolades").insert({
    student_id: studentId, accolade_id: id, is_active: true, first_earned_at: now, last_earned_at: now, times_earned: 1, updated_at: now,
  });
  if (error) return false; // already earned (primary key): never twice
  await db.from("accolade_events").insert({ student_id: studentId, accolade_id: id, event: "awarded", via: "automatic", reason: null });
  return true;
}

async function signalsOf(db: Db, studentId: string, since: number): Promise<Signal[]> {
  const out: Signal[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await db
      .from("accolade_signals").select("k, o, at").eq("student_id", studentId).gte("at", new Date(since).toISOString()).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data as { k: string; o: string; at: string }[]).map((r) => ({ k: r.k, o: r.o, t: Date.parse(r.at) })));
    if (data.length < 1000) break;
  }
  return out;
}

/** Part of every engine pass (inside its lock): rules made of recorded completions. */
export async function runVeiled(db: Db, input: EvalInput): Promise<number> {
  const x = input.expansion;
  const term = x && activeTerm(x);
  if (!x?.startedAt || !term?.begun_at) return 0;
  const rules = (await loadRules(db)).filter((r) => r.rule.per === "term");
  if (!rules.length) return 0;
  const since = Math.max(Date.parse(x.startedAt), Date.parse(term.begun_at));
  const subjectOf = new Map(input.papers.map((p) => [p.id, p.subject_id]));
  const mine = new Set((input.termSubjects ?? []).filter((t) => t.term_id === term.id).map((t) => t.subject_id));
  const archived = new Set(x.subjects.filter((s) => s.archived_at).map((s) => s.id));
  const usable = [...new Set(input.papers.map((p) => p.subject_id))].filter((s) => mine.has(s) && !archived.has(s));
  const members = new Set(x.enrolled);

  // Only the first time a student ever completes a PDF counts.
  const seen = new Set<string>();
  const events = new Map<string, Signal[]>();
  for (const c of [...input.completions].sort((a, b) => a.id - b.id)) {
    const sub = subjectOf.get(c.paper_id);
    const key = `${c.student_id}|${c.paper_id}`;
    if ((c.event ?? "completed") !== "completed" || !sub || seen.has(key)) continue;
    seen.add(key);
    const t = Date.parse(c.completed_at);
    if (t >= since) events.set(c.student_id, [...(events.get(c.student_id) ?? []), { k: "c", o: sub, t }]);
  }
  let changes = 0;
  for (const { id, rule } of rules) {
    const steps = order(rule.salt, term.id, usable).slice(0, rule.n);
    if (steps.length < rule.n) continue;
    for (const s of input.students) {
      const own = events.get(s.id) ?? [];
      if (!members.has(s.id) || input.everEarned.get(s.id)?.has(id)) continue;
      if (!matches({ ...rule, forbid: [] }, steps, own)) continue; // visits are only read when needed
      if (matches(rule, steps, [...own, ...(await signalsOf(db, s.id, since))]) && (await award(db, s.id, id))) {
        changes++;
        input.everEarned.set(s.id, new Set([...(input.everEarned.get(s.id) ?? []), id]));
      }
    }
  }
  return changes;
}

const WINDOW_MS = 10 * 60_000;
const PER_WINDOW = 12;

/** One genuine use of a mark on a page. Rate limited, so trying everything gets nowhere fast. */
export async function recordMark(studentId: string, place: string): Promise<{ unlocked: boolean }> {
  const db = createAdminClient();
  const { error } = await db.from("accolade_signals").insert({ student_id: studentId, k: "m", o: place });
  if (error) return { unlocked: false };
  const recent = (await signalsOf(db, studentId, Date.now() - WINDOW_MS)).filter((s) => s.k === "m");
  if (recent.length > PER_WINDOW) return { unlocked: false };
  let unlocked = false;
  for (const { id, rule } of await loadRules(db)) {
    if (rule.per !== "student" || rule.k !== "m" || !rule.from) continue;
    if (matches(rule, order(rule.salt, studentId, rule.from).slice(0, rule.n), recent) && (await award(db, studentId, id))) unlocked = true;
  }
  if (unlocked) {
    const { runAccoladeEngine } = await import("./engine"); // others (e.g. The Collector) may now apply
    await runAccoladeEngine({ wait: true });
  }
  return { unlocked };
}

/** Private accolades. Before accolades-6.sql there are none; any other failure is an error. */
export async function veiledIds(db: Db): Promise<Set<string>> {
  const { data, error } = await db.from("accolades").select("id").eq("veiled", true);
  if (error && !["42703", "PGRST204"].includes(error.code)) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.id as string));
}
