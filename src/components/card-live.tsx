"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/*
 * Keeps identity cards, leaderboard class chips and accolade rarity in step with the database
 * without a manual refresh. It listens for card and rarity changes over Supabase Realtime (Row Level Security
 * still applies) and then re-reads the page from the server, so what is shown is always the
 * authoritative value, never a guess made in the browser. It also re-reads after the
 * connection comes back and when the tab returns after being away, so nothing is missed.
 */
const AWAY_MS = 60_000;

export function CardLive() {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400); // several changes at once -> one refresh
    };
    let subscribedOnce = false;
    const channel = supabase
      .channel("student-cards-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "student_cards" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "accolade_rarity" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "leaderboard_pulse" }, refresh)
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (subscribedOnce) refresh(); // reconnected: catch up on anything missed meanwhile
        subscribedOnce = true;
      });

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) refresh();
    };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
      supabase.removeChannel(channel);
    };
  }, [router]);
  return null;
}
