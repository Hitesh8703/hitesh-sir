// Accolade shapes shared by server and browser code (no secrets).

export type Rarity = "common" | "uncommon" | "rare" | "exceptional" | "warning" | "secret";

export type AccoladeCard = {
  id: string;
  name: string;
  category: string;
  description: string;
  criteria: string;
  kind: "permanent" | "dynamic";
  rarity: Rarity;
  artwork: string;
  manualOnly: boolean;
  secret: boolean;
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

export const RARITY_STYLE: Record<Rarity, { label: string; pill: string; ring: string }> = {
  common: { label: "Common", pill: "bg-amber-100 text-amber-900 ring-amber-300", ring: "ring-amber-300" },
  uncommon: { label: "Uncommon", pill: "bg-slate-100 text-slate-800 ring-slate-300", ring: "ring-slate-300" },
  rare: { label: "Rare", pill: "bg-yellow-100 text-yellow-900 ring-yellow-400", ring: "ring-yellow-400" },
  exceptional: { label: "Exceptional", pill: "bg-violet-100 text-violet-900 ring-violet-400", ring: "ring-violet-400" },
  warning: { label: "Warning · Just for fun", pill: "bg-red-100 text-red-800 ring-red-300", ring: "ring-red-300" },
  secret: { label: "Secret · One of a kind", pill: "bg-gradient-to-r from-fuchsia-200 via-cyan-100 to-amber-100 text-ink-900 ring-fuchsia-300", ring: "ring-fuchsia-400" },
};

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
