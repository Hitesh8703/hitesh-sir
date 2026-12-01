"use client";

import { useState, useTransition } from "react";
import { CardEvolution, StudentCard, type StudentCardData } from "@/components/student-card";
import { setStrongSubject, markCardSeen } from "@/app/(student)/card-actions";
import type { CardClass } from "@/lib/cards/art";

const ORDER: CardClass[] = ["bronze", "silver", "gold", "diamond", "mythic"];

/**
 * Plays the one-time upgrade animation when the server says the card's class is above the
 * last class the student has seen. Reacts to fresh server data (e.g. after a live update),
 * and once dismissed it is recorded as seen on the server, so it never plays again, while a
 * student who was away sees it once when they next return.
 */
export function EvolutionGate({ data, seenClass }: { data: StudentCardData; seenClass: CardClass | null }) {
  const pending = seenClass !== null && ORDER.indexOf(data.cls) > ORDER.indexOf(seenClass);
  const [dismissedFor, setDismissedFor] = useState<CardClass | null>(null);
  if (!pending || !seenClass || dismissedFor === data.cls) return null;
  return (
    <CardEvolution
      key={data.cls}
      data={data}
      from={seenClass}
      onDone={() => {
        setDismissedFor(data.cls);
        markCardSeen().catch(() => {});
      }}
    />
  );
}

/** A student's card on their profile, with the Strong Subject picker when it's their own. */
export function CardShowcase({
  data,
  own,
  seenClass,
  subjects,
}: {
  data: StudentCardData;
  own: boolean;
  seenClass: CardClass | null;
  subjects: { id: string; name: string }[];
}) {
  const [saving, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const current = subjects.find((s) => s.name === data.strongSubject)?.id ?? "";
  return (
    <div className="flex flex-col items-center gap-4">
      <StudentCard data={data} reveal />
      {own && (
        <div className="w-full max-w-[300px]">
          <label htmlFor="strong-subject" className="label">
            Your strong subject
          </label>
          <select
            id="strong-subject"
            className="input"
            defaultValue={current}
            disabled={saving}
            onChange={(e) => {
              const value = e.target.value || null;
              start(async () => {
                const res = await setStrongSubject(value);
                setMessage(res.error ?? "Saved.");
              });
            }}
          >
            <option value="">Not chosen</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-ink-500" role="status">
            {saving ? "Saving…" : (message ?? "Shown on your card. It doesn't affect your rank or card class.")}
          </p>
        </div>
      )}
      {own && <EvolutionGate data={data} seenClass={seenClass} />}
    </div>
  );
}
