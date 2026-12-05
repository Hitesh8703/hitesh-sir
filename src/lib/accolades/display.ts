import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateAccolades } from "./evaluate";
import { loadEngineData, type AccoladeDef } from "./engine";
import { cache } from "react";
import { versioned } from "@/lib/class-data";
import { veiledIds } from "./veiled";
import { PRIVATE_RULE } from "./legends";
import { loadClassification, rarityOf, type Classification } from "./classification";
import type { AccoladeCard } from "./types";

/*
 * Read-only accolade data for the leaderboard, popups and collection pages.
 * Call only after the visitor is verified as an active student or Hitesh.
 * Returns names, accolades and dates only (no emails or account details).
 */

/** The portal's name in text stored before it was renamed (stored text itself is never changed). */
export const currentName = <T extends string | null>(t: T) => t?.replaceAll("Hitesh Sir", "Hitesh") as T;

function toCard(def: AccoladeDef, cls: Classification, veiled: Set<string>): Omit<AccoladeCard, "held" | "everEarned" | "statusText"> {
  const r = rarityOf(cls, def.id);
  return {
    id: def.id,
    name: def.name,
    category: def.category,
    description: currentName(def.description),
    criteria: currentName(def.criteria),
    kind: def.kind,
    primaryType: cls.primaryType.get(def.id) ?? def.kind,
    tags: cls.tags.get(def.id) ?? [],
    rarity: r.rarity,
    holders: r.holders,
    eligible: r.eligible,
    ownershipPct: r.pct,
    artwork: def.artwork,
    manualOnly: def.manual_only,
    secret: def.secret,
    veiled: veiled.has(def.id),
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

/** Reused while nothing in the database has changed (see class-data.ts). */
export const loadAccoladeBoard = cache(() => versioned("board", computeBoard, (b) => b.installed));

async function computeBoard(): Promise<AccoladeBoard> {
  const empty: AccoladeBoard = { installed: false, initialized: false, students: [], cards: {}, metrics: {} };
  try {
    const db = createAdminClient();
    const [{ data: engine, error }, { input, defs, rows }, cls, veiled] = await Promise.all([
      db.from("accolade_engine").select("initialized_at").eq("id", 1).maybeSingle(),
      loadEngineData(db),
      loadClassification(db),
      veiledIds(db),
    ]);
    if (error || !engine || !cls.installed) return empty; // the classification decides what stays hidden
    const { ranked, byStudent } = evaluateAccolades(input);
    const enabled = defs.filter((d) => d.is_enabled);
    const rowOf = new Map(rows.map((r) => [`${r.student_id}|${r.accolade_id}`, r]));

    const cards: Record<string, AccoladeCard[]> = {};
    for (const s of input.students) {
      const ev = byStudent.get(s.id)!;
      // Secret (hidden) accolades are invisible on a student's profile until THEY have earned
      // them: no name, artwork, rarity, progress or empty slot. Accolades of another semester
      // are shown only to students who already earned them.
      cards[s.id] = enabled
        .filter((def) => (!def.secret && !cls.hidden.has(def.id) && !ev.notApplicable.has(def.id)) || rowOf.has(`${s.id}|${def.id}`))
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
          ...toCard(def, cls, veiled),
          held,
          everEarned: !!row,
          statusText,
          firstEarnedAt: row?.first_earned_at ?? null,
          lastEarnedAt: row?.last_earned_at ?? null,
          timesEarned: row?.times_earned ?? 0,
          lastRevokedAt: row?.last_revoked_at ?? null,
          revokeReason: row && !row.is_active ? currentName(row.revoke_reason) : null,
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

/**
 * What one viewer may see. A private accolade reaches only a student who earned it themselves:
 * apply this to every set of cards before it is sent to a browser.
 */
export function viewFor(board: AccoladeBoard, viewerId: string, admin = false): AccoladeBoard {
  if (admin) return board;
  const own = new Set((board.cards[viewerId] ?? []).filter((c) => c.veiled).map((c) => c.id));
  // A private rule reaches only a student who has earned that accolade; others see only that it is held.
  const earned = new Set((board.cards[viewerId] ?? []).filter((c) => c.held || c.everEarned).map((c) => c.id));
  const shown = (c: AccoladeCard): AccoladeCard =>
    PRIVATE_RULE.has(c.id) && !earned.has(c.id)
      ? { ...c, description: "A secret accolade.", criteria: "How it is earned stays secret until you earn it yourself.", statusText: "", note: null, progress: null }
      : c;
  return { ...board, cards: Object.fromEntries(Object.entries(board.cards).map(([id, list]) => [id, list.filter((c) => !c.veiled || own.has(c.id)).map(shown)])) };
}

/** Only the accolades each student currently holds (what the leaderboard shows). */
export function heldOnly(board: AccoladeBoard): Record<string, AccoladeCard[]> {
  return Object.fromEntries(Object.entries(board.cards).map(([id, list]) => [id, list.filter((c) => c.held)]));
}
