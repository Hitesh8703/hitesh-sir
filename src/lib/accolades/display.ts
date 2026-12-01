import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateAccolades } from "./evaluate";
import { ensureAccoladesFresh, loadEngineData, type AccoladeDef } from "./engine";
import type { AccoladeCard } from "./types";

/*
 * Read-only accolade data for the leaderboard, popups and collection pages.
 * Call only after the visitor is verified as an active student or Hitesh.
 * Returns names, accolades and dates only (no emails or account details).
 */

function toCard(def: AccoladeDef): Omit<AccoladeCard, "held" | "everEarned" | "statusText"> {
  return {
    id: def.id,
    name: def.name,
    category: def.category,
    description: def.description,
    criteria: def.criteria,
    kind: def.kind,
    rarity: def.rarity,
    artwork: def.artwork,
    manualOnly: def.manual_only,
    secret: def.secret,
    firstEarnedAt: null,
    lastEarnedAt: null,
    timesEarned: 0,
    lastRevokedAt: null,
    revokeReason: null,
    retroactive: false,
    achievedAt: null,
    note: null,
    deadline: null,
    closed: false,
    progress: null,
  };
}

export type AccoladeBoard = {
  installed: boolean;
  initialized: boolean;
  students: { id: string; name: string; rank: number }[];
  /** Every enabled accolade for every active student (held, previously held or locked). */
  cards: Record<string, AccoladeCard[]>;
  /** Per-student completion numbers (for identity cards). */
  metrics: Record<string, { completedQP: number; completedSM: number; viewedAll: number }>;
};

export async function loadAccoladeBoard(): Promise<AccoladeBoard> {
  const empty: AccoladeBoard = { installed: false, initialized: false, students: [], cards: {}, metrics: {} };
  try {
    const db = createAdminClient();
    const { data: engine, error } = await db.from("accolade_engine").select("initialized_at").eq("id", 1).maybeSingle();
    if (error || !engine) return empty;
    await ensureAccoladesFresh();

    const { input, defs, rows } = await loadEngineData(db);
    const { ranked, byStudent } = evaluateAccolades(input);
    const enabled = defs.filter((d) => d.is_enabled);
    const rowOf = new Map(rows.map((r) => [`${r.student_id}|${r.accolade_id}`, r]));

    const cards: Record<string, AccoladeCard[]> = {};
    for (const s of input.students) {
      const ev = byStudent.get(s.id)!;
      // The secret accolade is invisible on a student's profile until THEY have earned it.
      // Accolades of another semester are shown only to students who already earned them.
      cards[s.id] = enabled
        .filter((def) => (!def.secret && !ev.notApplicable.has(def.id)) || rowOf.has(`${s.id}|${def.id}`))
        .map((def) => {
        const row = rowOf.get(`${s.id}|${def.id}`);
        const held = !!row?.is_active;
        const statusText = held
          ? (ev.status[def.id] ?? (def.kind === "dynamic" ? "Currently held" : "Earned"))
          : row
            ? "Previously earned – Not currently held"
            : (def.kind === "dynamic" || ev.subjectProgress[def.id]?.deadline) && ev.notHeldReason[def.id]
              ? ev.notHeldReason[def.id]
              : "Not earned yet";
        return {
          ...toCard(def),
          held,
          everEarned: !!row,
          statusText,
          firstEarnedAt: row?.first_earned_at ?? null,
          lastEarnedAt: row?.last_earned_at ?? null,
          timesEarned: row?.times_earned ?? 0,
          lastRevokedAt: row?.last_revoked_at ?? null,
          revokeReason: row && !row.is_active ? row.revoke_reason : null,
          retroactive: row?.retroactive ?? false,
          achievedAt: row?.achieved_at ?? null,
          note: row?.note ?? null,
          ...(ev.subjectProgress[def.id]
            ? {
                deadline: ev.subjectProgress[def.id].deadline,
                closed: ev.subjectProgress[def.id].closed,
                progress: { done: ev.subjectProgress[def.id].done, total: ev.subjectProgress[def.id].total },
              }
            : {}),
        };
      });
    }
    return {
      installed: true,
      initialized: !!engine.initialized_at,
      students: ranked.map((r) => ({ id: r.id, name: r.name, rank: r.rank })),
      cards,
      metrics: Object.fromEntries(
        [...byStudent.entries()].map(([id, ev]) => [id, { completedQP: ev.metrics.completedQP, completedSM: ev.metrics.completedSM, viewedAll: ev.metrics.viewedAll }]),
      ),
    };
  } catch (e) {
    console.error("Could not load accolades:", e);
    return empty;
  }
}

/** Only the accolades each student currently holds (what the leaderboard shows). */
export function heldOnly(board: AccoladeBoard): Record<string, AccoladeCard[]> {
  return Object.fromEntries(Object.entries(board.cards).map(([id, list]) => [id, list.filter((c) => c.held)]));
}
