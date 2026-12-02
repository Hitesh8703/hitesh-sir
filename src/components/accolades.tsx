"use client";

import { useEffect, useRef, useState } from "react";
import { formatWhen, ownershipText, type AccoladeCard } from "@/lib/accolades/types";
import { RarityMedal, RarityPill, TypeAndTags } from "@/components/rarity-medal";
import { reportInteraction } from "@/app/(student)/accolade-actions";

/** Tells the server (with its signed one-time token) that the student really opened this. */
export function reportOpened(token: string | undefined) {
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
    reportOpened(token);
  }, [token, target]);
  return null;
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

/** Round accolade artwork inside the frame of its current (live) rarity. */
export function AccoladeArt({ card, size, dim = false }: { card: AccoladeCard; size: number; dim?: boolean }) {
  return <RarityMedal src={card.artwork} alt={card.name} size={size} rarity={card.rarity} dim={dim} />;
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
    // The tap is answered first (the pressed state shows); the panel opens right after it.
    const t = setTimeout(() => {
      if (card && !d.open) d.showModal();
    });
    return () => clearTimeout(t);
  }, [card]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
      aria-labelledby="accolade-title"
      className="m-0 mx-auto mt-auto w-full max-w-full rounded-t-3xl border border-b-0 border-ink-300 bg-white p-0 text-ink-900 shadow-2xl backdrop:bg-black/75 sm:m-auto sm:w-[30rem] sm:rounded-3xl sm:border-b"
    >
      {card && (
        <div className="max-h-[88dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          <div className="relative flex flex-col items-center bg-gradient-to-b from-[#22334c] to-[#162234] px-6 pt-8 pb-6 text-center text-ink-900">
            <button
              type="button"
              onClick={onClose}
              autoFocus
              className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-ink-200 text-lg hover:bg-ink-300"
              aria-label="Close"
            >
              ×
            </button>
            <div className={card.held ? "" : "opacity-90"}>
              <AccoladeArt card={card} size={168} dim={!card.everEarned} />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-widest text-gold-300 uppercase">{card.category}</p>
            <h2 id="accolade-title" className="mt-1 font-display text-2xl font-semibold">
              {card.name}
            </h2>
            <div className="mt-3">
              <RarityPill rarity={card.rarity} />
            </div>
            <p className="mt-1.5 text-xs text-ink-600">{ownershipText(card)}</p>
            <div className="mt-3">
              <TypeAndTags primaryType={card.primaryType} tags={card.tags} onDark />
            </div>
            {card.manualOnly && <p className="mt-2 text-xs text-ink-600">Awarded personally by Hitesh Sir.</p>}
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
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-300">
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
                  <div className="col-span-2 rounded-xl bg-paper-dark p-3 text-xs text-ink-600">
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
      <ul className="-mx-1.5 mt-1.5 flex gap-2 overflow-x-auto px-1.5 py-2 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible" aria-label={`${studentName}'s accolades`}>
        {cards.map((c) => (
          <li key={c.id} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(c);
                reportOpened(tokens?.[c.id]);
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
      {open && <AccoladeDialog card={open} studentName={studentName} onClose={() => setOpen(null)} />}
    </>
  );
}
