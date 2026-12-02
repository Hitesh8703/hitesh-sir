"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { StudentCardData } from "@/components/student-card";
import { markCardSeen } from "@/app/(student)/card-actions";
import type { CardClass } from "@/lib/cards/art";

// Loaded only for a student whose card has really evolved.
const CardEvolution = dynamic(() => import("@/components/student-card").then((m) => m.CardEvolution), { ssr: false });

/**
 * Plays the one-time upgrade animation when the server says the card's class is above the
 * last class the student has seen. Reacts to fresh server data (e.g. after a live update),
 * and once dismissed it is recorded as seen on the server, so it never plays again, while a
 * student who was away sees it once when they next return.
 */
export function EvolutionGate({ data, seenClass, pending }: { data: StudentCardData; seenClass: CardClass | null; pending: boolean }) {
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
