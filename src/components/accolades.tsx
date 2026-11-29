"use client";

import { useEffect, useRef, useState } from "react";
import { RARITY_STYLE, formatWhen, type AccoladeCard } from "@/lib/accolades/types";
import { reportInteraction } from "@/app/(student)/accolade-actions";

/** Tells the server (with its signed one-time token) that the student really opened this. */
function report(token: string | undefined) {
  if (!token) return;
  reportInteraction(token)
    .then((r) => {
      if (r?.unlocked) window.dispatchEvent(new Event("accolades:changed"));
    })
    .catch(() => {});
}

/** Fires once when a student opens someone's accolade collection (not on prefetch or refresh). */
export function VisitBeacon({ token, target }: { token?: string; target: string }) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!token || sent.current === target) return;
    sent.current = target;
    report(token);
  }, [token, target]);
  return null;
}

/** "Closes 7 Dec, 12:00 pm" in India time. */
function shortWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** "3 days 4 hours left" (time left until the deadline). */
function timeLeft(iso: string) {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "deadline passed";
  const h = Math.floor(ms / 3600_000);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} day${d === 1 ? "" : "s"} ${h % 24} h left`;
  const m = Math.floor((ms % 3600_000) / 60_000);
  return h >= 1 ? `${h} h ${m} min left` : `${m} min left`;
}

/** Small round accolade image. */
export function AccoladeArt({ card, size, dim = false }: { card: AccoladeCard; size: number; dim?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small local SVGs; next/image adds nothing here
    <img
      src={card.artwork}
      alt={card.name}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={`block rounded-full ${dim ? "opacity-40 grayscale" : ""}`}
      style={{ width: size, height: size }}
    />
  );
}

/** Detail popup for one accolade of one student. */
export function AccoladeDialog({
  card,
  studentName,
  onClose,
}: {
  card: AccoladeCard | null;
  studentName: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (card && !d.open) d.showModal();
    if (!card && d.open) d.close();
  }, [card]);

  const rarity = card ? RARITY_STYLE[card.rarity] : null;
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
      aria-labelledby="accolade-title"
      className="m-auto w-[min(92vw,30rem)] rounded-3xl border-0 bg-white p-0 text-ink-900 shadow-2xl backdrop:bg-ink-950/60 backdrop:backdrop-blur-sm"
    >
      {card && rarity && (
        <div className="max-h-[85dvh] overflow-y-auto">
          <div className="relative flex flex-col items-center bg-gradient-to-b from-ink-900 to-ink-800 px-6 pt-8 pb-6 text-center text-white">
            <button
              type="button"
              onClick={onClose}
              autoFocus
              className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-white/10 text-lg hover:bg-white/20"
              aria-label="Close"
            >
              ×
            </button>
            <div className={`rounded-full p-1 ring-4 ${rarity.ring} ${card.held ? "" : "opacity-80"}`}>
              <AccoladeArt card={card} size={168} dim={!card.everEarned} />
            </div>
            <p className="mt-4 text-xs font-semibold tracking-widest text-gold-300 uppercase">{card.category}</p>
            <h2 id="accolade-title" className="mt-1 font-display text-2xl font-semibold">
              {card.name}
            </h2>
            <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-semibold">
              <span className={`rounded-full px-2.5 py-1 ring-1 ${rarity.pill}`}>{rarity.label}</span>
              <span className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/20">
                {card.manualOnly ? "Special · awarded by Hitesh Sir" : card.kind === "dynamic" ? "Dynamic · can be lost" : "Permanent"}
              </span>
            </div>
          </div>

          <div className="space-y-5 p-6 text-sm">
            <p className="text-base text-ink-700">{card.description}</p>

            <div>
              <p className="eyebrow">How to unlock</p>
              <p className="mt-1 text-ink-800">{card.criteria}</p>
            </div>

            {card.deadline && (
              <div
                className={`rounded-2xl p-4 ring-1 ${
                  card.closed && !card.everEarned ? "bg-red-50 ring-red-200" : card.closed ? "bg-ink-100/60 ring-ink-200" : "bg-gold-200/30 ring-gold-300"
                }`}
              >
                <p className="font-semibold">
                  {card.closed ? "Deadline passed" : "Earn it before the exam deadline"}: {formatWhen(card.deadline)} IST
                </p>
                {card.closed && !card.everEarned ? (
                  <p className="mt-1 text-red-800">Opportunity closed – subject examination deadline passed.</p>
                ) : !card.closed && !card.everEarned && card.progress ? (
                  <>
                    <p className="mt-1 text-ink-700">
                      {studentName === "You" ? "Your" : `${studentName}'s`} progress: {card.progress.done}/{card.progress.total} eligible PDFs completed
                      {" · "}
                      {timeLeft(card.deadline)}
                    </p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-gold-500" style={{ width: `${card.progress.total ? (card.progress.done / card.progress.total) * 100 : 0}%` }} />
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-ink-700">Earned before the deadline — kept permanently.</p>
                )}
              </div>
            )}

            <div
              className={`rounded-2xl p-4 ring-1 ${
                card.held
                  ? "bg-emerald-50 ring-emerald-200"
                  : card.everEarned
                    ? "bg-amber-50 ring-amber-200"
                    : "bg-ink-100/60 ring-ink-200"
              }`}
            >
              <p className="font-semibold">
                {studentName} ·{" "}
                {card.held ? "Currently held" : card.everEarned ? "Previously earned – Not currently held" : "Not earned yet"}
              </p>
              {card.statusText && !card.statusText.startsWith("Previously earned") && (
                <p className="mt-1 text-ink-700">{card.statusText}</p>
              )}
              {!card.held && card.revokeReason && <p className="mt-1 text-ink-700">Why it was lost: {card.revokeReason}</p>}
              {card.note && <p className="mt-2 italic text-ink-700">“{card.note}” — Hitesh Sir</p>}
            </div>

            {card.everEarned && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div>
                  <dt className="text-xs text-ink-500">First earned</dt>
                  <dd className="font-medium">{formatWhen(card.firstEarnedAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">Latest award</dt>
                  <dd className="font-medium">{formatWhen(card.lastEarnedAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">Times earned</dt>
                  <dd className="font-medium">{card.timesEarned}</dd>
                </div>
                {card.lastRevokedAt && (
                  <div>
                    <dt className="text-xs text-ink-500">Last lost</dt>
                    <dd className="font-medium">{formatWhen(card.lastRevokedAt)}</dd>
                  </div>
                )}
                {card.retroactive && (
                  <div className="col-span-2 rounded-xl bg-paper p-3 text-xs text-ink-600">
                    Awarded retroactively for work done before accolades existed.
                    {card.achievedAt
                      ? ` Recorded completion times show it was actually achieved on ${formatWhen(card.achievedAt)}.`
                      : " The exact original date isn't recorded, so the award date is shown."}
                  </div>
                )}
              </dl>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Row of small accolade circles (used under each name on the leaderboard). */
export function AccoladeStrip({
  cards,
  studentName,
  size = 30,
  tokens,
}: {
  cards: AccoladeCard[];
  studentName: string;
  size?: number;
  tokens?: Record<string, string>;
}) {
  const [open, setOpen] = useState<AccoladeCard | null>(null);
  if (cards.length === 0) return null;
  return (
    <>
      <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={`${studentName}'s accolades`}>
        {cards.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => {
                setOpen(c);
                report(tokens?.[c.id]);
              }}
              title={c.name}
              aria-label={`${c.name} – view details`}
              className="block rounded-full transition duration-150 hover:scale-115 hover:shadow-md hover:shadow-gold-500/30 focus-visible:scale-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              <AccoladeArt card={c} size={size} />
            </button>
          </li>
        ))}
      </ul>
      <AccoladeDialog card={open} studentName={studentName} onClose={() => setOpen(null)} />
    </>
  );
}

/** Full collection grid: held, previously earned, and locked sections. */
export function AccoladeCollection({
  cards,
  studentName,
  tokens,
}: {
  cards: AccoladeCard[];
  studentName: string;
  tokens?: Record<string, string>;
}) {
  const [open, setOpen] = useState<AccoladeCard | null>(null);
  const held = cards.filter((c) => c.held);
  const before = cards.filter((c) => !c.held && c.everEarned);
  const locked = cards.filter((c) => !c.everEarned && !c.closed);
  const closed = cards.filter((c) => !c.everEarned && c.closed);

  const grid = (list: AccoladeCard[], state: "held" | "before" | "locked" | "closed") => (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {list.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => {
              setOpen(c);
              report(tokens?.[c.id]);
            }}
            className="group flex h-full w-full flex-col items-center gap-2 rounded-2xl border border-ink-200 bg-white p-3 text-center transition hover:-translate-y-0.5 hover:border-gold-400 focus-visible:outline-2 focus-visible:outline-gold-500"
          >
            <span className="transition group-hover:scale-105">
              <AccoladeArt card={c} size={72} dim={state === "locked" || state === "closed"} />
            </span>
            <span className={`text-xs font-semibold leading-tight ${state === "locked" || state === "closed" ? "text-ink-400" : ""}`}>{c.name}</span>
            {state === "before" && <span className="text-[10px] font-medium text-amber-700">Not currently held</span>}
            {state === "locked" && c.deadline && (
              <span className="rounded-full bg-gold-200/50 px-2 py-0.5 text-[10px] font-semibold text-gold-700">
                {c.progress ? `${c.progress.done}/${c.progress.total} · ` : ""}closes {shortWhen(c.deadline)}
              </span>
            )}
            {state === "closed" && <span className="text-[10px] font-semibold text-red-700">Opportunity closed</span>}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">
          Currently held <span className="text-base font-normal text-ink-500">({held.length})</span>
        </h2>
        {held.length ? grid(held, "held") : <p className="text-sm text-ink-600">No accolades held right now.</p>}
      </section>
      {before.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">
            Previously earned <span className="text-base font-normal text-ink-500">({before.length})</span>
          </h2>
          {grid(before, "before")}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">
          Locked <span className="text-base font-normal text-ink-500">({locked.length})</span>
        </h2>
        {locked.length ? grid(locked, "locked") : <p className="text-sm text-ink-600">Every accolade unlocked. Legendary.</p>}
      </section>
      {closed.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">
            Closed <span className="text-base font-normal text-ink-500">({closed.length})</span>
          </h2>
          <p className="text-sm text-ink-600">The subject&apos;s examination deadline has passed, so these can no longer be earned this term.</p>
          {grid(closed, "closed")}
        </section>
      )}
      <AccoladeDialog card={open} studentName={studentName} onClose={() => setOpen(null)} />
    </div>
  );
}
