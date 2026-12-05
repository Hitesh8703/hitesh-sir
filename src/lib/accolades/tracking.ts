import "server-only";
import { after } from "next/server";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EvalInput } from "./evaluate";
import { activeTerm, findFirstBlood, trackTerm, type Expansion, type ExpansionTerm, type Reign, type TermState } from "./expansion";
import { findVanguard, trackElite, type Elite } from "./elite";
import { findFinalBlows, type FinalBlowClaim } from "./legends";

/*
 * Records the facts the portal did not keep before (leaderboard history, reigns, page visits).
 * Server only. Everything here is inactive until accolades-6.sql has been run.
 */

type Db = ReturnType<typeof createAdminClient>;

async function rows<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 500_000; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    const got = (data ?? []) as T[];
    out.push(...got);
    if (got.length < 1000) break;
  }
  return out;
}

/** Null before accolades-6.sql (the new accolades then simply do not exist). */
export async function loadExpansion(db: Db): Promise<Expansion | null> {
  const start = await db.from("accolade_tracking").select("started_at").eq("id", 1).maybeSingle<{ started_at: string }>();
  if (start.error) {
    // The table is not there yet. Any other error must not look like "no data".
    if (["PGRST205", "42P01"].includes(start.error.code)) return null;
    throw new Error(start.error.message);
  }
  const [terms, subjects, reigns, champions, claims, defs, termSubjects, elite, finalBlows] = await Promise.all([
    rows<ExpansionTerm>((f, t) => db.from("academic_terms").select("id, is_current, begun_at, ends_at, finalized_at").order("id").range(f, t)),
    rows<Expansion["subjects"][number]>((f, t) => db.from("subjects").select("id, created_at, archived_at").order("id").range(f, t)),
    rows<Reign>((f, t) => db.from("accolade_reigns").select("term_id, student_id, since, until, usurped").order("id").range(f, t)),
    rows<Expansion["champions"][number]>((f, t) => db.from("term_standings").select("term_id, student_id, viewed").eq("rank", 1).order("term_id").range(f, t)),
    loadClaims(db),
    rows<{ id: string; kind: string; hidden: boolean; secret: boolean; veiled: boolean; manual_only: boolean; is_enabled: boolean }>((f, t) =>
      db.from("accolades").select("id, kind, hidden, secret, veiled, manual_only, is_enabled").order("id").range(f, t)),
    rows<{ term_id: string; subject_id: string }>((f, t) => db.from("term_subjects").select("term_id, subject_id").order("term_id").order("subject_id").range(f, t)),
    loadElite(db),
    loadFinalBlows(db),
  ]);
  const term = activeTerm({ terms });
  const [enrolled, activity, states] = term
    ? await Promise.all([
        rows<{ student_id: string }>((f, t) => db.from("term_enrollments").select("student_id").eq("term_id", term.id).order("student_id").range(f, t)),
        rows<{ student_id: string; subject_id: string; status: "in_progress" | "completed"; last_activity: string }>((f, t) =>
          db.from("term_activity").select("student_id, paper_id, subject_id, status, last_activity").eq("term_id", term.id).order("student_id").order("paper_id").range(f, t)),
        rows<TermState>((f, t) =>
          db.from("accolade_term_state").select("term_id, student_id, rank, viewed, completed, saw_rankings_at, outside_at, bottom_at").eq("term_id", term.id).order("student_id").range(f, t)),
      ])
    : [[], [], []];
  // Same rule as the leaderboard: a subject counts in its semesters; an unassigned one in all.
  const mine = new Set(termSubjects.filter((s) => s.term_id === term?.id).map((s) => s.subject_id));
  const assigned = new Set(termSubjects.map((s) => s.subject_id));
  return {
    startedAt: start.data?.started_at ?? null,
    terms,
    enrolled: enrolled.map((e) => e.student_id),
    activity: activity
      .filter((a) => mine.has(a.subject_id) || !assigned.has(a.subject_id))
      .map((a) => ({ student_id: a.student_id, status: a.status, updated_at: a.last_activity })),
    states,
    reigns,
    champions,
    claims,
    subjects,
    elite,
    finalBlows,
    collectible: defs.filter((d) => d.is_enabled && d.kind === "permanent" && !d.hidden && !d.secret && !d.veiled && !d.manual_only).map((d) => d.id),
  };
}

/** Records behind the part 7 accolades. Null before accolades-7.sql (those accolades then do not exist). */
async function loadElite(db: Db): Promise<Elite | null> {
  const clock = await db.from("accolade_elite_clock").select("started_at, tracked_at").eq("id", 1).maybeSingle<{ started_at: string; tracked_at: string | null }>();
  if (clock.error) {
    if (["PGRST205", "42P01"].includes(clock.error.code)) return null;
    throw new Error(clock.error.message);
  }
  const [weeks, rivalries, vanguard, finals, standings] = await Promise.all([
    rows<Elite["weeks"][number]>((f, t) => db.from("accolade_week_ranks").select("term_id, week_start, student_id, rank, of_total, viewed").order("term_id").order("week_start").order("student_id").range(f, t)),
    loadRivalries(db),
    loadVanguard(db),
    rows<Elite["finals"][number]>((f, t) => db.from("term_completion").select("term_id, student_id, completed, available").order("term_id").order("student_id").range(f, t)),
    rows<Elite["standings"][number]>((f, t) => db.from("term_standings").select("term_id, rank, student_id, viewed, completed").order("term_id").order("rank").range(f, t)),
  ]);
  return { startedAt: clock.data?.started_at ?? null, trackedAt: clock.data?.tracked_at ?? null, weeks, rivalries, vanguard, finals, standings };
}
const loadRivalries = (db: Db) =>
  rows<Elite["rivalries"][number]>((f, t) => db.from("accolade_rivalries").select("id, term_id, student_id, rival_id, gap, since, broken_at").order("id").range(f, t));
const loadVanguard = (db: Db) =>
  rows<Elite["vanguard"][number]>((f, t) => db.from("vanguard_claims").select("term_id, slot, student_id, achieved_at").order("term_id").order("slot").range(f, t));

/** The Final Blow claims. Null before accolades-8.sql (the accolade then is not evaluated). */
async function loadFinalBlows(db: Db): Promise<FinalBlowClaim[] | null> {
  const probe = await db.from("final_blow_claims").select("subject_id").limit(1);
  if (probe.error) {
    if (["PGRST205", "42P01"].includes(probe.error.code)) return null;
    throw new Error(probe.error.message);
  }
  return rows<FinalBlowClaim>((f, t) => db.from("final_blow_claims").select("subject_id, student_id, achieved_at").order("subject_id").range(f, t));
}

const loadClaims = (db: Db) =>
  rows<Expansion["claims"][number]>((f, t) => db.from("first_blood_claims").select("subject_id, student_id, achieved_at").order("subject_id").range(f, t));

/** Brings the records up to date. Runs inside the engine's lock, before the rules are applied. */
export async function updateTracking(db: Db, input: EvalInput): Promise<void> {
  const x = input.expansion;
  if (!x) return;
  const ok = ({ error }: { error: { message: string } | null }) => {
    if (error) throw new Error(error.message);
  };
  if (!x.startedAt) {
    ok(await db.from("accolade_tracking").upsert({ id: 1 }, { onConflict: "id", ignoreDuplicates: true }));
    const { data, error } = await db.from("accolade_tracking").select("started_at").eq("id", 1).single<{ started_at: string }>();
    ok({ error });
    x.startedAt = data!.started_at;
  }
  const change = trackTerm(x, input.students, input.now);
  const at = input.now.toISOString();
  // Part 7 compares against the standings recorded at the previous pass, so it is worked out first.
  const e = x.elite;
  const eliteChange = e ? trackElite(x, e, input.students, input.now) : null;
  if (change?.reign) {
    const r = change.reign;
    const { data, error } = await db.rpc("change_reign", { p_term: r.term_id, p_old: r.from, p_new: r.to, p_usurped: r.usurped });
    ok({ error });
    if (data) {
      for (const q of x.reigns) if (q.term_id === r.term_id && !q.until) q.until = at;
      if (r.to) x.reigns.push({ term_id: r.term_id, student_id: r.to, since: at, until: null, usurped: r.usurped });
    }
  }
  if (change?.rankEvents.length) ok(await db.from("accolade_rank_events").insert(change.rankEvents));
  if (change?.states.length) {
    // saw_rankings_at belongs to the visit recorder and is never written here.
    ok(
      await db.from("accolade_term_state").upsert(
        change.states.map(({ term_id, student_id, rank, viewed, completed, outside_at, bottom_at }) => ({
          term_id, student_id, rank, viewed, completed, outside_at, bottom_at, updated_at: at,
        })),
        { onConflict: "term_id,student_id" },
      ),
    );
    const fresh = new Set(change.states.map((s) => s.student_id));
    x.states = [...x.states.filter((s) => !fresh.has(s.student_id)), ...change.states];
  }
  // One winner per new subject: the primary key settles it even if two passes ever overlapped.
  const wins = findFirstBlood(x, input.completions, input.publications ?? []);
  if (wins.length) {
    ok(await db.from("first_blood_claims").upsert(wins, { onConflict: "subject_id", ignoreDuplicates: true }));
    x.claims = await loadClaims(db);
  }
  // The Final Blow: one student per subject, settled by the primary key.
  if (x.finalBlows) {
    const blows = findFinalBlows(input.subjects ?? x.subjects, x.finalBlows, input.completions, input.publications ?? []);
    if (blows.length) {
      ok(await db.from("final_blow_claims").upsert(blows, { onConflict: "subject_id", ignoreDuplicates: true }));
      x.finalBlows = await loadFinalBlows(db);
    }
  }
  if (e && eliteChange) await saveElite(db, x, e, eliteChange, input, at);
}

/** Saves weekly snapshots, rivalries and Vanguard places. Every write is safe to repeat. */
async function saveElite(db: Db, x: Expansion, e: Elite, change: ReturnType<typeof trackElite>, input: EvalInput, at: string) {
  const ok = ({ error }: { error: { message: string; code?: string } | null }) => {
    if (error && error.code !== "23505") throw new Error(error.message); // 23505: already recorded
  };
  if (!e.startedAt) {
    ok(await db.from("accolade_elite_clock").upsert({ id: 1 }, { onConflict: "id", ignoreDuplicates: true }));
    const { data, error } = await db.from("accolade_elite_clock").select("started_at").eq("id", 1).single<{ started_at: string }>();
    ok({ error });
    e.startedAt = data!.started_at;
  }
  if (change.weeks.length) {
    ok(await db.from("accolade_week_ranks").upsert(change.weeks, { onConflict: "term_id,week_start,student_id", ignoreDuplicates: true }));
    e.weeks.push(...change.weeks);
  }
  if (change.broken.length) {
    ok(await db.from("accolade_rivalries").update({ broken_at: at }).in("id", change.broken).is("broken_at", null));
  }
  for (const r of change.open) ok(await db.from("accolade_rivalries").insert(r)); // one open rivalry per pair (unique index)
  if (change.broken.length || change.open.length) e.rivalries = await loadRivalries(db);

  // The Vanguard: the database gives out at most three places per semester, one per student.
  const holders = new Set([...input.everEarned].filter(([, ids]) => ids.has("vanguard")).map(([id]) => id));
  const term = activeTerm(x);
  const candidates = findVanguard(x, e, input.students, input.completions, input.publications ?? [], holders);
  for (const c of candidates) {
    const { data, error } = await db.rpc("claim_vanguard", { p_term: term!.id, p_student: c.student_id, p_at: c.achieved_at });
    ok({ error });
    if (data == null) break; // all places taken
  }
  if (candidates.length) e.vanguard = await loadVanguard(db);
  ok(await db.from("accolade_elite_clock").update({ tracked_at: at }).eq("id", 1));
  e.trackedAt = at;
}

/** A visit to a page that some accolades depend on: r = Rankings, p = Player Profile. */
export async function saveVisit(studentId: string, page: "r" | "p"): Promise<void> {
  const db = createAdminClient();
  await Promise.all([
    db.from("accolade_signals").insert({ student_id: studentId, k: page }),
    page === "r" ? db.rpc("note_rankings_visit", { p_student: studentId }) : null,
  ]);
}

/** Called while the page is prepared for a signed-in student (a prefetch is not a visit). */
export async function recordVisitLater(studentId: string, page: "r" | "p") {
  const h = await headers();
  if (h.get("next-router-prefetch") || h.get("next-router-segment-prefetch") || `${h.get("purpose")} ${h.get("sec-purpose")}`.includes("prefetch")) return;
  after(() => saveVisit(studentId, page).catch(() => {})); // never delays or breaks the page
}
