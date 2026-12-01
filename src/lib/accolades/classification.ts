import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isRarity, type AccoladeTag, type PrimaryType, type RarityInfo } from "./types";

/*
 * Primary types, classification tags and live rarity, read from the database (the single
 * source of truth: rarity is calculated there by triggers, never in the browser).
 * Works before accolades-5.sql is installed too, with safe fallbacks.
 */

type Db = ReturnType<typeof createAdminClient>;

export type TagDef = AccoladeTag & { builtin: boolean; sortOrder: number };

export type Classification = {
  installed: boolean;
  primaryType: Map<string, PrimaryType>;
  /** Shown to a student only once they have earned it (Secret tag or the protected secret accolade). */
  hidden: Set<string>;
  tags: Map<string, AccoladeTag[]>;
  rarity: Map<string, RarityInfo>;
  allTags: TagDef[];
};

type DefLike = { id: string; kind: "permanent" | "dynamic"; rarity: string; category: string; secret: boolean };

const FALLBACK_RARITY: RarityInfo = { rarity: "unavailable", holders: 0, eligible: 0, pct: null };

export function rarityOf(c: Classification, id: string): RarityInfo {
  return c.rarity.get(id) ?? FALLBACK_RARITY;
}

export async function loadClassification(defs: DefLike[], db: Db = createAdminClient()): Promise<Classification> {
  const fallback: Classification = {
    installed: false,
    primaryType: new Map(defs.map((d) => [d.id, d.rarity === "warning" || d.category === "Just for fun" ? "just_for_fun" : d.kind])),
    hidden: new Set(defs.filter((d) => d.secret).map((d) => d.id)),
    tags: new Map(),
    rarity: new Map(),
    allTags: [],
  };
  try {
    const [types, tagRows, links, rarity] = await Promise.all([
      db.from("accolades").select("id, primary_type, hidden"),
      db.from("accolade_tags").select("id, label, description, builtin, sort_order").order("sort_order").order("label"),
      db.from("accolade_tag_links").select("accolade_id, tag_id"),
      db.from("accolade_rarity").select("accolade_id, rarity, holders, eligible, ownership_pct"),
    ]);
    if (types.error || tagRows.error || links.error || rarity.error) return fallback;

    const allTags: TagDef[] = (tagRows.data ?? []).map((t) => ({
      id: t.id as string,
      label: t.label as string,
      description: t.description as string,
      builtin: !!t.builtin,
      sortOrder: t.sort_order as number,
    }));
    const tagById = new Map(allTags.map((t) => [t.id, t]));
    const tags = new Map<string, AccoladeTag[]>();
    for (const l of (links.data ?? []) as { accolade_id: string; tag_id: string }[]) {
      const t = tagById.get(l.tag_id);
      if (!t) continue;
      if (!tags.has(l.accolade_id)) tags.set(l.accolade_id, []);
      tags.get(l.accolade_id)!.push({ id: t.id, label: t.label, description: t.description });
    }
    for (const list of tags.values()) list.sort((a, b) => (tagById.get(a.id)!.sortOrder - tagById.get(b.id)!.sortOrder) || a.label.localeCompare(b.label));

    const primaryType = new Map(fallback.primaryType);
    const hidden = new Set(fallback.hidden);
    for (const r of (types.data ?? []) as { id: string; primary_type: PrimaryType | null; hidden: boolean | null }[]) {
      if (r.primary_type) primaryType.set(r.id, r.primary_type);
      if (r.hidden) hidden.add(r.id);
    }

    const rarityMap = new Map<string, RarityInfo>();
    for (const r of (rarity.data ?? []) as { accolade_id: string; rarity: string | null; holders: number; eligible: number; ownership_pct: number | string | null }[]) {
      if (!isRarity(r.rarity)) continue;
      rarityMap.set(r.accolade_id, {
        rarity: r.rarity,
        holders: r.holders,
        eligible: r.eligible,
        pct: r.ownership_pct == null ? null : Number(r.ownership_pct),
      });
    }
    return { installed: true, primaryType, hidden, tags, rarity: rarityMap, allTags };
  } catch {
    return fallback;
  }
}
