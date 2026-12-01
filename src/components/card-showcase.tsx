"use client";

import { useState } from "react";
import { CardEvolution, StudentCard, type StudentCardData } from "@/components/student-card";
import { markCardSeen } from "@/app/(student)/card-actions";
import { CARD_CLASSES, type CardClass } from "@/lib/cards/art";

/**
 * Plays the one-time upgrade animation when the server says the card's class is above the
 * last class the student has seen. Reacts to fresh server data (e.g. after a live update),
 * and once dismissed it is recorded as seen on the server, so it never plays again, while a
 * student who was away sees it once when they next return.
 */
export function EvolutionGate({ data, seenClass }: { data: StudentCardData; seenClass: CardClass | null }) {
  const pending = seenClass !== null && CARD_CLASSES.indexOf(data.cls) > CARD_CLASSES.indexOf(seenClass);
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

/** A student's card on their profile (read-only: everything on it is earned, nothing is chosen). */
export function CardShowcase({ data, own, seenClass }: { data: StudentCardData; own: boolean; seenClass: CardClass | null }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <StudentCard data={data} reveal />
      {own && <EvolutionGate data={data} seenClass={seenClass} />}
    </div>
  );
}
