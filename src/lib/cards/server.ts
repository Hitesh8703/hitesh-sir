import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { CARD_CLASSES, classFor, formatSerial, type CardClass } from "./art";
import type { StudentCardData } from "@/components/student-card";
import { RARITY_RANK } from "@/lib/accolades/types";
import { loadLeaderboards } from "@/lib/leaderboard";
import { loadAccoladeBoard } from "@/lib/accolades/display";
import { versioned } from "@/lib/class-data";

/*
 * Student identity cards — trusted server code only.
 * The class is computed here from the accolade history; students can only choose
 * nothing on their card. Upgrades are permanent: a card never moves down a class.
 */

type Db = ReturnType<typeof createAdminClient>;
type Threshold = { class: CardClass; min_distinct: number; sort_order: number };
type CardRow = { student_id: string; serial_no: number; card_class: CardClass; seen_class: string | null };

const order = (cls: string, t: Threshold[]) => t.find((x) => x.class === cls)?.sort_order ?? 0;

async function loadThresholds(db: Db): Promise<Threshold[] | null> {
  const { data, error } = await db.from("card_classes").select("class, min_distinct, sort_order").order("sort_order");
  return error || !data?.length ? null : (data as Threshold[]);
}

/**
 * Makes sure every active student has a card and the right class. Called by the accolade
 * engine after each run (under its lock), so it never races with itself.
 */
export async function syncCards(db: Db = createAdminClient()): Promise<void> {
  const thresholds = await loadThresholds(db);
  if (!thresholds) return; // cards not installed yet
  const [{ data: students }, { data: cards }, { data: rows }] = await Promise.all([
    db.from("profiles").select("id").eq("role", "student").eq("status", "active"),
    db.from("student_cards").select("student_id, serial_no, card_class, seen_class"),
    db.from("student_accolades").select("student_id, accolade_id"),
  ]);
  const cardOf = new Map(((cards ?? []) as CardRow[]).map((c) => [c.student_id, c]));
  const distinct = new Map<string, Set<string>>();
  for (const r of (rows ?? []) as { student_id: string; accolade_id: string }[]) {
    if (!distinct.has(r.student_id)) distinct.set(r.student_id, new Set());
    distinct.get(r.student_id)!.add(r.accolade_id);
  }
  const now = new Date().toISOString();
  // Every card's history starts with Bronze (cards created by the database itself, the
  // moment a first accolade arrives, get this starting entry here). One idempotent query.
  const starts = ((cards ?? []) as CardRow[]).map((c) => ({ student_id: c.student_id, from_class: null, to_class: "bronze", distinct_count: 0, via: "automatic" }));
  if (starts.length) await db.from("card_evolutions").upsert(starts, { onConflict: "student_id,to_class", ignoreDuplicates: true });
  for (const s of (students ?? []) as { id: string }[]) {
    const n = distinct.get(s.id)?.size ?? 0;
    const target = classFor(n, thresholds);
    let card = cardOf.get(s.id);
    if (!card) {
      // New student: a Bronze card with the next serial (the database assigns it).
      const { data: created } = await db
        .from("student_cards")
        .insert({ student_id: s.id, card_class: "bronze", seen_class: "bronze", class_since: now })
        .select("student_id, serial_no, card_class, seen_class")
        .maybeSingle<CardRow>();
      if (!created) continue; // created concurrently elsewhere: next run handles it
      await db.from("card_evolutions").upsert(
        { student_id: s.id, from_class: null, to_class: "bronze", distinct_count: n, via: "automatic" },
        { onConflict: "student_id,to_class", ignoreDuplicates: true },
      );
      card = created;
    }
    if (order(target, thresholds) <= order(card.card_class, thresholds)) continue; // never downgrade
    const { data: updated } = await db
      .from("student_cards")
      .update({ card_class: target, class_since: now })
      .eq("student_id", s.id)
      .eq("card_class", card.card_class)
      .select("student_id");
    if (!updated?.length) continue;
    // Record every class passed through (e.g. Bronze -> Gold also records Silver), once each.
    const passed = CARD_CLASSES.filter((k) => order(k, thresholds) > order(card!.card_class, thresholds) && order(k, thresholds) <= order(target, thresholds));
    let from: string = card.card_class;
    for (const k of passed) {
      await db.from("card_evolutions").upsert(
        { student_id: s.id, from_class: from, to_class: k, distinct_count: n, via: "automatic" },
        { onConflict: "student_id,to_class", ignoreDuplicates: true },
      );
      from = k;
    }
  }
}

const SUBJECTS = ["statistics-specialist", "accounts-ace", "macro-master", "people-person", "marketing-maven"];
const SEALS = ["completionist", "five-star-student", "hidden-gem"];

export type CardsBundle = {
  installed: boolean;
  /** `evolved`: the class is above the last one this student has been shown. */
  cards: Record<string, StudentCardData & { seenClass: CardClass | null; evolved: boolean }>;
};

/** Everything needed to draw every active student's card (read-only). */
export const loadCards = () => versioned("cards", computeCards, (b) => b.installed);

async function computeCards(): Promise<CardsBundle> {
  const empty: CardsBundle = { installed: false, cards: {} };
  try {
    const db = createAdminClient();
    const [board, boards, { data: people }, { data: apps }, { data: cardRows, error }, { data: rows }] = await Promise.all([
      loadAccoladeBoard(),
      loadLeaderboards(),
      db.from("profiles").select("id, created_at").eq("role", "student"),
      db.from("applications").select("student_id, reviewed_at").eq("status", "approved").not("student_id", "is", null),
      db.from("student_cards").select("student_id, serial_no, card_class, seen_class"),
      db.from("student_accolades").select("student_id, accolade_id"),
    ]);
    if (error || !board.installed) return empty;
    // Joining date: the moment Hitesh approved the student (accounts are created on approval).
    const joined = new Map(((people ?? []) as { id: string; created_at: string }[]).map((p) => [p.id, p.created_at]));
    for (const a of (apps ?? []) as { student_id: string; reviewed_at: string | null }[]) {
      if (a.reviewed_at && joined.has(a.student_id)) joined.set(a.student_id, a.reviewed_at);
    }
    const semesterRows = boards.semester?.rows ?? [];
    const distinct = new Map<string, Set<string>>();
    for (const r of (rows ?? []) as { student_id: string; accolade_id: string }[]) {
      if (!distinct.has(r.student_id)) distinct.set(r.student_id, new Set());
      distinct.get(r.student_id)!.add(r.accolade_id);
    }
    const out: CardsBundle["cards"] = {};
    for (const card of (cardRows ?? []) as CardRow[]) {
      const student = board.students.find((s) => s.id === card.student_id);
      if (!student) continue; // suspended / not active
      const list = board.cards[card.student_id] ?? [];
      const ever = (id: string) => list.some((c) => c.id === id && c.everEarned);
      const held = (id: string) => list.some((c) => c.id === id && c.held);
      // The three rarest accolade types ever genuinely earned, by the live rarity. A revoked
      // permanent award (taken back by Hitesh) was not genuine; a lost dynamic one still counts.
      const medals = list
        .filter((c) => c.everEarned && !c.veiled && (c.held || c.kind === "dynamic"))
        .sort((a, b) =>
          RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] ||
          (a.ownershipPct ?? 101) - (b.ownershipPct ?? 101) ||
          (a.firstEarnedAt ?? "").localeCompare(b.firstEarnedAt ?? "") ||
          a.id.localeCompare(b.id),
        )
        .slice(0, 3)
        .map((c) => ({ id: c.id, name: c.name, artwork: c.artwork, rarity: c.rarity }));
      const at = semesterRows.findIndex((r) => r.id === card.student_id);
      const m = board.metrics[card.student_id];
      out[card.student_id] = {
        studentId: card.student_id,
        name: student.name,
        serial: formatSerial(card.serial_no),
        cls: card.card_class,
        rank: at >= 0 ? at + 1 : null,
        joinedAt: joined.get(card.student_id) ?? null,
        papers: m?.completedQP ?? 0,
        materials: m?.completedSM ?? 0,
        distinct: distinct.get(card.student_id)?.size ?? 0,
        medals,
        deco: {
          subjectPips: SUBJECTS.map(ever),
          seals: SEALS.filter((id) => (id === "hidden-gem" ? held(id) : ever(id))).length,
          flame: ever("on-fire") || ever("unstoppable"),
          trailblazer: ever("trailblazer"),
        },
        crown: at === 0 && semesterRows[0].viewed > 0,
        secret: held("enigma"),
        seenClass: (card.seen_class as CardClass | null) ?? null,
        evolved: !!card.seen_class && CARD_CLASSES.indexOf(card.card_class) > CARD_CLASSES.indexOf(card.seen_class as CardClass),
      };
    }
    return { installed: true, cards: out };
  } catch (e) {
    console.error("Could not load cards:", e);
    return empty;
  }
}

export async function markSeenFor(studentId: string) {
  const db = createAdminClient();
  const { data } = await db.from("student_cards").select("card_class").eq("student_id", studentId).maybeSingle<{ card_class: string }>();
  if (data) await db.from("student_cards").update({ seen_class: data.card_class }).eq("student_id", studentId);
}
