// Accolade shapes shared by server and browser code (no secrets).

/** Ownership rarity, calculated by the database (never set by hand). */
export type Rarity =
  | "common"
  | "uncommon"
  | "rare"
  | "exceptional"
  | "legendary"
  | "mythical"
  | "one_of_a_kind"
  | "unowned"
  | "unavailable";

/** One primary behaviour type per accolade. */
export type PrimaryType = "permanent" | "dynamic" | "just_for_fun";

export type AccoladeTag = { id: string; label: string; description: string };

/** Current rarity of one accolade plus the numbers it was calculated from. */
export type RarityInfo = { rarity: Rarity; holders: number; eligible: number; pct: number | null };

export type AccoladeCard = {
  id: string;
  name: string;
  category: string;
  description: string;
  criteria: string;
  /** Real earning behaviour (decides how ownership is counted). */
  kind: "permanent" | "dynamic";
  primaryType: PrimaryType;
  tags: AccoladeTag[];
  rarity: Rarity;
  holders: number;
  eligible: number;
  ownershipPct: number | null;
  artwork: string;
  manualOnly: boolean;
  secret: boolean;
  /** Private: shown only to the student who earned it (and Hitesh). */
  veiled: boolean;
  held: boolean;
  everEarned: boolean;
  statusText: string;
  firstEarnedAt: string | null;
  lastEarnedAt: string | null;
  timesEarned: number;
  lastRevokedAt: string | null;
  revokeReason: string | null;
  retroactive: boolean;
  achievedAt: string | null;
  note: string | null;
  /** Subject mastery only: exam deadline (ISO), whether it has passed, and progress. */
  deadline: string | null;
  closed: boolean;
  progress: { done: number; total: number } | null;
};

export const RARITIES: Rarity[] = ["common", "uncommon", "rare", "exceptional", "legendary", "mythical", "one_of_a_kind", "unowned", "unavailable"];
export const isRarity = (v: unknown): v is Rarity => typeof v === "string" && (RARITIES as string[]).includes(v);

/** Rarest first (used for sorting medals). */
export const RARITY_RANK: Record<Rarity, number> = {
  one_of_a_kind: 7, mythical: 6, legendary: 5, exceptional: 4, rare: 3, uncommon: 2, common: 1, unowned: 0, unavailable: 0,
};

/** Label and chip style for each rarity (the medal frames live in accolade-rarity.css). */
export const RARITY_STYLE: Record<Rarity, { label: string; pill: string }> = {
  common: { label: "Common", pill: "acc-pill acc-pill-common" },
  uncommon: { label: "Uncommon", pill: "acc-pill acc-pill-uncommon" },
  rare: { label: "Rare", pill: "acc-pill acc-pill-rare" },
  exceptional: { label: "Exceptional", pill: "acc-pill acc-pill-exceptional" },
  legendary: { label: "Legendary", pill: "acc-pill acc-pill-legendary" },
  mythical: { label: "Mythical", pill: "acc-pill acc-pill-mythical" },
  one_of_a_kind: { label: "One of a Kind", pill: "acc-pill acc-pill-one_of_a_kind" },
  unowned: { label: "Unowned", pill: "acc-pill acc-pill-unowned" },
  unavailable: { label: "Unavailable", pill: "acc-pill acc-pill-unowned" },
};

export const PRIMARY_TYPE_STYLE: Record<PrimaryType, { label: string; hint: string }> = {
  permanent: { label: "Permanent", hint: "Kept forever once earned." },
  dynamic: { label: "Dynamic", hint: "Held only while the criteria are met; can be lost and regained." },
  just_for_fun: { label: "Just for Fun", hint: "A light-hearted accolade." },
};

/** "Earned by 3 of 12 students (25%)" for an accolade's rarity numbers. */
export function ownershipText(c: Pick<AccoladeCard, "rarity" | "holders" | "eligible" | "ownershipPct" | "kind">): string {
  if (c.rarity === "unavailable") return "No eligible students right now, so its rarity can't be calculated.";
  if (c.rarity === "unowned") return c.kind === "dynamic" ? "Nobody holds it right now." : "Nobody has earned it yet.";
  const verb = c.kind === "dynamic" ? "Currently held by" : "Earned by";
  const pct = c.ownershipPct == null ? "" : ` (${Number(Number(c.ownershipPct).toFixed(1))}%)`;
  return `${verb} ${c.holders} of ${c.eligible} student${c.eligible === 1 ? "" : "s"}${pct}`;
}

export function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
