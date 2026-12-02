"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { AccoladeArt, AccoladeDialog, reportOpened } from "@/components/accolades";
import { RarityPill } from "@/components/rarity-medal";
import { PRIMARY_TYPE_STYLE, RARITIES, RARITY_RANK, RARITY_STYLE, type AccoladeCard, type PrimaryType, type Rarity } from "@/lib/accolades/types";

type State = "held" | "before" | "locked" | "closed";
const stateOf = (c: AccoladeCard): State => (c.held ? "held" : c.everEarned ? "before" : c.closed ? "closed" : "locked");
const SECTIONS: { id: State; title: string; note?: string }[] = [
  { id: "held", title: "Currently held" },
  { id: "before", title: "Previously earned", note: "Earned before, but not held right now." },
  { id: "locked", title: "Locked" },
  { id: "closed", title: "Closed", note: "The subject's examination deadline has passed, so these can no longer be earned this term." },
];
const SHOW = [
  { id: "all", label: "All" },
  { id: "earned", label: "Earned" },
  { id: "locked", label: "Locked" },
] as const;

/** "Closes 7 Dec, 12:00 pm" in India time. */
const shortWhen = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** One medal in the grid. Not redrawn when a filter or the details panel changes. */
const Tile = memo(function Tile({ c, state, onOpen }: { c: AccoladeCard; state: State; onOpen: (c: AccoladeCard) => void }) {
  const dim = state === "locked" || state === "closed";
  return (
    <li className="cv-tile">
      <button
        type="button"
        onClick={() => onOpen(c)}
        className={`flex h-full w-full flex-col items-center gap-2.5 rounded-2xl border px-3 py-5 text-center transition-[border-color,transform] hover:border-gold-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 active:scale-[0.97] ${
          dim ? "border-ink-200/70 bg-paper-dark/60" : "border-ink-200 bg-gradient-to-b from-(--tile-1) to-(--tile-2)"
        }`}
      >
        <AccoladeArt card={c} size={84} dim={dim} />
        <span className={`mt-1 text-[15px] leading-tight font-semibold wrap-anywhere ${dim ? "text-ink-600" : ""}`}>{c.name}</span>
        <RarityPill rarity={c.rarity} className={`acc-pill-sm ${dim ? "opacity-75" : ""}`} />
        {state === "locked" && c.deadline && (
          <span className="text-xs leading-snug text-gold-700">
            {c.progress ? `${c.progress.done} of ${c.progress.total} done. ` : ""}Closes {shortWhen(c.deadline)}
          </span>
        )}
      </button>
    </li>
  );
});

/**
 * A student's collection with filters. Every filter option comes from the accolades the
 * server decided may be shown, so a secret accolade never hints at its existence here.
 */
export function AccoladeCollection({ cards, studentName, tokens }: { cards: AccoladeCard[]; studentName: string; tokens?: Record<string, string> }) {
  const [open, setOpen] = useState<AccoladeCard | null>(null);
  const choose = useCallback(
    (c: AccoladeCard) => {
      setOpen(c);
      reportOpened(tokens?.[c.id]);
    },
    [tokens],
  );
  const [show, setShow] = useState<(typeof SHOW)[number]["id"]>("all");
  const [type, setType] = useState("");
  const [rarity, setRarity] = useState("");
  const [tag, setTag] = useState("");
  const [more, setMore] = useState(false); // phones: the three lists stay folded until asked for
  const extra = [type, rarity, tag].filter(Boolean).length;

  const options = useMemo(() => {
  const types = (Object.keys(PRIMARY_TYPE_STYLE) as PrimaryType[]).filter((t) => cards.some((c) => c.primaryType === t));
  const rarities = [...RARITIES].filter((r) => cards.some((c) => c.rarity === r)).sort((a, b) => RARITY_RANK[b] - RARITY_RANK[a]);
  const tags = [...new Map(cards.flatMap((c) => c.tags).map((t) => [t.id, t.label])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  return { types, rarities, tags };
  }, [cards]);
  const { types, rarities, tags } = options;
  const matches = cards.filter(
    (c) =>
      (show === "all" || (show === "earned") === c.everEarned) &&
      (!type || c.primaryType === type) &&
      (!rarity || c.rarity === rarity) &&
      (!tag || (tag === "none" ? c.tags.length === 0 : c.tags.some((t) => t.id === tag))),
  );
  const filtered = show !== "all" || !!type || !!rarity || !!tag;
  const clear = () => {
    setShow("all");
    setType("");
    setRarity("");
    setTag("");
  };

  return (
    <div className="space-y-8">
      <div className="card space-y-4 p-4 sm:p-5">
        <div role="group" aria-label="Show" className="flex gap-1 rounded-xl border border-ink-200 bg-paper-dark p-1">
          {SHOW.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={show === s.id}
              onClick={() => setShow(s.id)}
              className={`min-h-11 flex-1 rounded-lg text-sm font-semibold ${show === s.id ? "bg-ink-200 text-gold-700" : "text-ink-600 hover:text-ink-900"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button type="button" aria-expanded={more} aria-controls="acc-filters" onClick={() => setMore(!more)} className="btn btn-outline w-full sm:hidden">
          {more ? "Hide filters" : extra ? `Filters (${extra} on)` : "Filters"}
        </button>
        <div id="acc-filters" className={`grid-cols-1 gap-3 sm:grid sm:grid-cols-3 ${more ? "grid" : "hidden"}`}>
          <label className="text-sm font-medium text-ink-700">
            Behaviour
            <select value={type} onChange={(e) => setType(e.target.value)} className="input mt-1.5">
              <option value="">Any behaviour</option>
              {types.map((t) => (
                <option key={t} value={t}>{PRIMARY_TYPE_STYLE[t].label}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-ink-700">
            Rarity
            <select value={rarity} onChange={(e) => setRarity(e.target.value)} className="input mt-1.5">
              <option value="">Any rarity</option>
              {rarities.map((r: Rarity) => (
                <option key={r} value={r}>{RARITY_STYLE[r].label}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-ink-700">
            Tag
            <select value={tag} onChange={(e) => setTag(e.target.value)} className="input mt-1.5">
              <option value="">Any tag</option>
              {tags.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
              <option value="none">No tag</option>
            </select>
          </label>
        </div>
        {filtered && (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-ink-600" role="status">
              {matches.length} of {cards.length} shown
            </p>
            <button type="button" onClick={clear} className="btn btn-ghost min-h-11 px-3">
              Clear filters
            </button>
          </div>
        )}
      </div>

      {matches.length === 0 && <p className="card p-6 text-ink-600">No accolades match these filters. Clear them to see everything.</p>}

      {SECTIONS.map(({ id, title, note }) => {
        const list = matches.filter((c) => stateOf(c) === id);
        if (list.length === 0) return null;
        return (
          <section key={id}>
            <h2 className="font-display text-xl font-semibold">
              {title} <span className="text-base font-normal text-ink-500">({list.length})</span>
            </h2>
            {note && <p className="mt-1 text-sm text-ink-600">{note}</p>}
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {list.map((c) => (
                <Tile key={c.id} c={c} state={id} onOpen={choose} />
              ))}
            </ul>
          </section>
        );
      })}
      {open && <AccoladeDialog card={open} studentName={studentName} onClose={() => setOpen(null)} />}
    </div>
  );
}
