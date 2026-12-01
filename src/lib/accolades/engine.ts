import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateAccolades, MASTERY_CATEGORY, type EvalInput, type PaperKind } from "./evaluate";
import { ensureEnigmaPaths } from "./enigma";
import { syncCards } from "@/lib/cards/server";

/*
 * The accolade engine. Trusted server code only (uses the secret key): reads the
 * portal's existing records, asks evaluate.ts who qualifies, then awards / revokes
 * accolades and writes the history. A database lock makes sure two runs never
 * overlap, so awards are never duplicated even when students act at the same time.
 */

type Db = ReturnType<typeof createAdminClient>;
type Via = "automatic" | "backfill" | "admin";

export type AccoladeDef = {
  id: string;
  name: string;
  category: string;
  description: string;
  criteria: string;
  kind: "permanent" | "dynamic";
  rarity: "common" | "uncommon" | "rare" | "exceptional" | "warning";
  artwork: string;
  manual_only: boolean;
  secret: boolean;
  is_enabled: boolean;
  subject_id: string | null;
  sort_order: number;
  /** Semester a subject-mastery accolade belongs to (null = every semester). */
  term_id: string | null;
  /** When its historical backfill ran; null = still to do (runs when it is switched on). */
  backfilled_at: string | null;
};

/** Subject-mastery accolades are identified by category, so the admin can add more later. */
export const isMastery = (d: Pick<AccoladeDef, "category" | "subject_id" | "secret">) =>
  d.category === MASTERY_CATEGORY && !d.secret;

export type StudentAccoladeRow = {
  student_id: string;
  accolade_id: string;
  is_active: boolean;
  first_earned_at: string;
  last_earned_at: string;
  times_earned: number;
  last_revoked_at: string | null;
  revoke_reason: string | null;
  retroactive: boolean;
  achieved_at: string | null;
  note: string | null;
};

const PAGE = 1000;
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 500_000; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

const DEF_COLUMNS = "id, name, category, description, criteria, kind, rarity, artwork, manual_only, is_enabled, subject_id, sort_order";

/** Accolade definitions. Works with older databases (before accolades-2.sql / accolades-4.sql). */
async function loadDefs(db: Db): Promise<AccoladeDef[]> {
  try {
    return await fetchAll<AccoladeDef>((f, t) =>
      db.from("accolades").select(`${DEF_COLUMNS}, secret, term_id, backfilled_at`).order("sort_order").range(f, t));
  } catch {
    // Before part 4: everything that exists was already backfilled.
    const legacy = { term_id: null, backfilled_at: "legacy" };
    try {
      const old = await fetchAll<Omit<AccoladeDef, "term_id" | "backfilled_at">>((f, t) =>
        db.from("accolades").select(`${DEF_COLUMNS}, secret`).order("sort_order").range(f, t));
      return old.map((d) => ({ ...d, ...legacy }));
    } catch {
      const old = await fetchAll<Omit<AccoladeDef, "secret" | "term_id" | "backfilled_at">>((f, t) =>
        db.from("accolades").select(DEF_COLUMNS).order("sort_order").range(f, t));
      return old.map((d) => ({ ...d, secret: false, ...legacy }));
    }
  }
}

/** Semesters, their subjects, archived subjects and each student's semester (empty before part 4). */
async function loadTerms(db: Db) {
  try {
    const [terms, termSubjects, subjects, studentTerms] = await Promise.all([
      fetchAll<NonNullable<EvalInput["terms"]>[number]>((f, t) => db.from("academic_terms").select("id, is_current, closed_at").order("id").range(f, t)),
      fetchAll<NonNullable<EvalInput["termSubjects"]>[number]>((f, t) =>
        db.from("term_subjects").select("term_id, subject_id").order("term_id").order("subject_id").range(f, t)),
      fetchAll<NonNullable<EvalInput["subjects"]>[number]>((f, t) => db.from("subjects").select("id, archived_at").order("id").range(f, t)),
      fetchAll<{ id: string; term_id: string | null }>((f, t) =>
        db.from("profiles").select("id, term_id").eq("role", "student").order("id").range(f, t)),
    ]);
    if (!terms.length) return {};
    return { terms, termSubjects, subjects, studentTerm: Object.fromEntries(studentTerms.map((s) => [s.id, s.term_id])) };
  } catch {
    return {};
  }
}

/** Progress rows, with the first-view time when available. */
async function loadProgress(db: Db): Promise<EvalInput["progress"]> {
  return fetchAll<EvalInput["progress"][number]>((f, t) =>
    db.from("paper_progress").select("student_id, paper_id, status, updated_at, first_viewed_at").order("student_id").order("paper_id").range(f, t));
}

/** Everything the rules need, straight from the existing tables. */
export async function loadEngineData(db: Db = createAdminClient()) {
  const [students, papers, progress, completions, defs, rows, states] = await Promise.all([
    fetchAll<{ id: string; full_name: string }>((f, t) =>
      db.from("profiles").select("id, full_name").eq("role", "student").eq("status", "active").order("id").range(f, t)),
    fetchAll<{ id: string; subject_id: string; kind: PaperKind }>((f, t) =>
      db.from("papers").select("id, subject_id, kind").order("id").range(f, t)),
    loadProgress(db),
    loadCompletions(db),
    loadDefs(db),
    fetchAll<StudentAccoladeRow>((f, t) =>
      db.from("student_accolades").select("student_id, accolade_id, is_active, first_earned_at, last_earned_at, times_earned, last_revoked_at, revoke_reason, retroactive, achieved_at, note").order("student_id").order("accolade_id").range(f, t)),
    fetchAll<{ student_id: string; comeback_armed: boolean }>((f, t) =>
      db.from("accolade_student_state").select("student_id, comeback_armed").order("student_id").range(f, t)),
  ]);

  const mastery = defs.filter((d) => isMastery(d) && d.is_enabled).map((d) => ({ id: d.id, subject_id: d.subject_id, term_id: d.term_id }));
  const [{ deadlines, publications }, termData] = await Promise.all([loadDeadlineData(db), loadTerms(db)]);
  const everEarned = new Map<string, Set<string>>();
  const activeNow = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!everEarned.has(r.student_id)) everEarned.set(r.student_id, new Set());
    everEarned.get(r.student_id)!.add(r.accolade_id);
    if (r.is_active) {
      if (!activeNow.has(r.student_id)) activeNow.set(r.student_id, new Set());
      activeNow.get(r.student_id)!.add(r.accolade_id);
    }
  }

  const input: EvalInput = {
    now: new Date(),
    // Same names (and fallback) as the leaderboard, so name tie-breaks match exactly.
    students: students.map((s) => ({ id: s.id, name: s.full_name || "Student" })),
    papers,
    progress,
    completions,
    mastery,
    ...termData,
    everEarned,
    activeNow,
    comebackArmed: new Map(states.map((s) => [s.student_id, s.comeback_armed])),
    enabled: new Set(defs.filter((d) => d.is_enabled).map((d) => d.id)),
    deadlines,
    publications,
  };
  return { input, defs, rows };
}

/** Completion history; works before and after the 'event' column exists (accolades-3.sql). */
async function loadCompletions(db: Db): Promise<EvalInput["completions"]> {
  try {
    return await fetchAll<EvalInput["completions"][number]>((f, t) =>
      db.from("paper_completion_events").select("id, student_id, paper_id, completed_at, event").order("id").range(f, t));
  } catch {
    return fetchAll<EvalInput["completions"][number]>((f, t) =>
      db.from("paper_completion_events").select("id, student_id, paper_id, completed_at").order("id").range(f, t));
  }
}

export type DeadlineRow = { id: number; accolade_id: string; term: string; deadline: string; created_at: string; closed?: boolean };

/** Active subject-mastery deadlines and the PDF publication log (empty before accolades-3.sql). */
export async function loadDeadlineData(db: Db = createAdminClient()) {
  try {
    const [rows, publications] = await Promise.all([
      fetchAll<DeadlineRow>((f, t) =>
        db.from("accolade_deadlines").select("id, accolade_id, term, deadline, created_at").is("superseded_at", null).order("id").range(f, t)),
      fetchAll<NonNullable<EvalInput["publications"]>[number]>((f, t) =>
        db.from("paper_publications").select("paper_id, subject_id, published_at, deleted_at").order("paper_id").range(f, t)),
    ]);
    const deadlines = Object.fromEntries(rows.map((r) => [r.accolade_id, r.deadline])) as EvalInput["deadlines"];
    const now = Date.now();
    for (const r of rows) r.closed = Date.parse(r.deadline) <= now; // closed at or after the deadline
    return { deadlines, publications: publications as EvalInput["publications"], rows };
  } catch {
    return { deadlines: undefined, publications: undefined, rows: [] as DeadlineRow[] };
  }
}

/** One evaluation pass: compares eligibility with what is stored and fixes any difference. */
async function evaluateAndApply(db: Db, via: Via): Promise<number> {
  const { input, defs, rows } = await loadEngineData(db);
  const { byStudent } = evaluateAccolades(input);
  const rowOf = new Map(rows.map((r) => [`${r.student_id}|${r.accolade_id}`, r]));
  const now = new Date().toISOString();
  let changes = 0;

  for (const s of input.students) {
    const ev = byStudent.get(s.id)!;
    for (const def of defs) {
      // Deactivated: history kept, nothing changes. Manual (Hidden Gem) and secret (The Enigma)
      // accolades are never touched by the rules engine.
      if (!def.is_enabled || def.manual_only || def.secret) continue;
      // A newly switched-on accolade gets its historical backfill on this pass (marked
      // retroactive, with the proven achievement time); after that it runs normally.
      const viaFor: Via = def.backfilled_at ? via : "backfill";
      const row = rowOf.get(`${s.id}|${def.id}`);
      const eligible = ev.eligible.has(def.id);
      const shouldAward = eligible && !row?.is_active;
      const shouldRevoke = def.kind === "dynamic" && !eligible && !!row?.is_active;

      // History is written only when the database confirms the change really happened, so a
      // retry or an overlapping pass can never record the same award or loss twice.
      if (shouldAward) {
        let changed: boolean;
        if (!row) {
          const { error } = await db.from("student_accolades").insert({
            student_id: s.id,
            accolade_id: def.id,
            is_active: true,
            first_earned_at: now,
            last_earned_at: now,
            times_earned: 1,
            retroactive: viaFor === "backfill",
            achieved_at: viaFor === "backfill" ? (ev.achievedAt[def.id] ?? null) : null,
            updated_at: now,
            ...(ev.context[def.id] && def.backfilled_at !== "legacy" ? { context: ev.context[def.id] } : {}),
          });
          if (error && error.code !== "23505") throw new Error(error.message); // 23505 = already exists (never duplicate)
          changed = !error;
        } else {
          const { data, error } = await db
            .from("student_accolades")
            .update({ is_active: true, last_earned_at: now, times_earned: row.times_earned + 1, updated_at: now })
            .eq("student_id", s.id)
            .eq("accolade_id", def.id)
            .eq("is_active", false)
            .select("student_id");
          if (error) throw new Error(error.message);
          changed = !!data?.length;
        }
        if (!changed) continue;
        await db.from("accolade_events").insert({
          student_id: s.id,
          accolade_id: def.id,
          event: "awarded",
          via: viaFor,
          reason: ev.status[def.id] ?? null,
        });
        changes++;
      } else if (shouldRevoke) {
        const reason = ev.notHeldReason[def.id] ?? "No longer meets the criteria";
        const { data, error } = await db
          .from("student_accolades")
          .update({ is_active: false, last_revoked_at: now, revoke_reason: reason, updated_at: now })
          .eq("student_id", s.id)
          .eq("accolade_id", def.id)
          .eq("is_active", true)
          .select("student_id");
        if (error) throw new Error(error.message);
        if (!data?.length) continue;
        await db.from("accolade_events").insert({ student_id: s.id, accolade_id: def.id, event: "revoked", via: viaFor, reason });
        changes++;
      }
    }
  }

  // Backfill finished for every switched-on accolade that still needed it.
  const backfilled = defs.filter((d) => d.is_enabled && !d.backfilled_at && !d.manual_only && !d.secret).map((d) => d.id);
  if (backfilled.length) {
    const { error } = await db.from("accolades").update({ backfilled_at: now }).in("id", backfilled).is("backfilled_at", null);
    if (error) throw new Error(error.message);
  }

  // Remember ranks and Comeback eligibility for next time.
  const stateRows = input.students.map((s) => {
    const ev = byStudent.get(s.id)!;
    return { student_id: s.id, last_rank: ev.rank, comeback_armed: ev.comebackArmed, updated_at: now };
  });
  if (stateRows.length) {
    const { error } = await db.from("accolade_student_state").upsert(stateRows, { onConflict: "student_id" });
    if (error) throw new Error(error.message);
  }
  return changes;
}

async function tryLock(db: Db, token: string) {
  const nowIso = new Date().toISOString();
  const until = new Date(Date.now() + 60_000).toISOString();
  const { data } = await db
    .from("accolade_engine")
    .update({ locked_until: until, lock_token: token, dirty: false })
    .eq("id", 1)
    .or(`locked_until.is.null,locked_until.lt."${nowIso}"`)
    .select("id");
  return !!data?.length;
}

/**
 * Re-evaluates every active student's accolades. Safe to call any time and as often
 * as needed: it changes only what is actually different. If another run is already
 * in progress, it asks that run to go once more instead of running twice.
 */
export async function runAccoladeEngine(opts: { via?: Via; wait?: boolean } = {}): Promise<{ ran: boolean; changes: number; error?: string }> {
  const db = createAdminClient();
  try {
    const { data: engine, error } = await db.from("accolade_engine").select("initialized_at").eq("id", 1).maybeSingle();
    if (error || !engine) return { ran: false, changes: 0 }; // accolades not installed yet
    // Until Hitesh runs the initial historical backfill, the engine stays dormant.
    if (!engine.initialized_at && opts.via !== "backfill") return { ran: false, changes: 0 };
    const via: Via = opts.via === "backfill" && engine.initialized_at ? "automatic" : (opts.via ?? "automatic");

    const token = crypto.randomUUID();
    let locked = await tryLock(db, token);
    for (let i = 0; !locked && opts.wait && i < 25; i++) {
      await new Promise((r) => setTimeout(r, 300));
      locked = await tryLock(db, token);
    }
    if (!locked) {
      await db.from("accolade_engine").update({ dirty: true }).eq("id", 1);
      return { ran: false, changes: 0 };
    }

    let changes = 0;
    try {
      for (let round = 0; round < 3; round++) {
        changes += await evaluateAndApply(db, round === 0 ? via : "automatic");
        // Something changed while we were working? Go once more.
        const { data: again } = await db
          .from("accolade_engine")
          .update({ dirty: false })
          .eq("id", 1)
          .eq("lock_token", token)
          .eq("dirty", true)
          .select("id");
        if (!again?.length) break;
      }
    } finally {
      const now = new Date().toISOString();
      await db
        .from("accolade_engine")
        .update({ locked_until: null, lock_token: null, last_run_at: now, ...(via === "backfill" ? { initialized_at: now } : {}) })
        .eq("id", 1)
        .eq("lock_token", token);
    }
    // Every eligible student keeps a valid, unique secret path (new students get theirs here).
    await ensureEnigmaPaths().catch(() => {});
    // Identity cards: upgrade classes from the (just updated) accolade history.
    await syncCards().catch((e) => console.error("Card sync failed:", e));
    return { ran: true, changes };
  } catch (e) {
    console.error("Accolade engine failed:", e);
    return { ran: false, changes: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Runs the engine after the response is sent (keeps pages and PDF opening fast). */
export function runAccoladeEngineLater() {
  after(() => runAccoladeEngine());
}

const RECHECK_MS = 10 * 60 * 1000;

/**
 * Safety net, called when leaderboards are shown: once per India-time day it re-checks
 * synchronously (so broken streaks disappear right after midnight), and otherwise
 * re-checks in the background if nothing has run for 10 minutes.
 */
export async function ensureAccoladesFresh() {
  try {
    const { data } = await createAdminClient().from("accolade_engine").select("initialized_at, last_run_at").eq("id", 1).maybeSingle();
    if (!data?.initialized_at) return;
    const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
    ist.setUTCHours(0, 0, 0, 0);
    const midnight = ist.getTime() - 5.5 * 3600 * 1000;
    const last = data.last_run_at ? new Date(data.last_run_at).getTime() : 0;
    if (last < midnight) await runAccoladeEngine({ wait: true });
    else if (Date.now() - last > RECHECK_MS) runAccoladeEngineLater();
  } catch {
    // Never break a page because of the safety net.
  }
}
