"use client";

import { startTransition, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/*
 * Keeps what is on screen in step with the database without a manual refresh. It listens for
 * changes over Supabase Realtime (Row Level Security still applies) and then re-reads the page
 * from the server, so what is shown is always the authoritative value.
 *
 * To stay light: the connection code loads after the page is usable; activity elsewhere in the
 * class only refreshes pages that show it; refreshes are grouped, never run while the tab is
 * hidden, and never block a tap or a swipe. A page that was visited earlier and has changed
 * since is refreshed when it is opened again.
 */
const AWAY_MS = 60_000;
const GAP_MS = 2_000; // at most one background refresh in this time (the first is immediate)
const SHOWS_CLASS_ACTIVITY = ["/dashboard", "/rankings", "/profile", "/admin"];
const SHOWS_ACCOLADES = [...SHOWS_CLASS_ACTIVITY, "/accolades", "/admin/accolades"];

export function CardLive() {
  const router = useRouter();
  const pathname = usePathname();
  const path = useRef(pathname);
  const changedAt = useRef({ activity: 0, accolades: 0 });
  const renderedAt = useRef(new Map<string, number>());
  const schedule = useRef<() => void>(() => {});

  // Opening a section: refresh it if something it shows changed since it was last rendered.
  useEffect(() => {
    path.current = pathname;
    const last = renderedAt.current.get(pathname);
    renderedAt.current.set(pathname, Date.now());
    if (last === undefined) return;
    const { activity, accolades } = changedAt.current;
    if ((SHOWS_CLASS_ACTIVITY.includes(pathname) && activity > last) || (SHOWS_ACCOLADES.includes(pathname) && accolades > last)) schedule.current();
  }, [pathname]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let notices: ReturnType<typeof setTimeout> | undefined;
    let lastRefresh = 0;
    let waiting = false;
    let cleanup = () => {};
    let stopped = false;

    const refresh = () => {
      if (document.visibilityState === "hidden") {
        waiting = true; // done once, when the tab is looked at again
        return;
      }
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        lastRefresh = Date.now();
        renderedAt.current.set(path.current, lastRefresh);
        startTransition(() => router.refresh());
      }, Math.max(350, GAP_MS - (Date.now() - lastRefresh)));
    };
    schedule.current = refresh;
    const changed = (kind: "activity" | "accolades") => {
      changedAt.current[kind] = Date.now();
      if ((kind === "activity" ? SHOWS_CLASS_ACTIVITY : SHOWS_ACCOLADES).includes(path.current)) refresh();
      if (kind === "accolades") {
        // Perhaps one of ours: ask for the student's own new notices (grouped).
        clearTimeout(notices);
        notices = setTimeout(() => window.dispatchEvent(new Event("accolades:changed")), 1200);
      }
    };
    const everything = () => {
      changed("activity");
      changed("accolades");
    };

    const connect = async () => {
      const { createClient } = await import("@/lib/supabase/client");
      if (stopped) return;
      const supabase = createClient();
      let subscribedOnce = false;
      const on = (table: string, kind: "activity" | "accolades") => ["postgres_changes", { event: "*", schema: "public", table }, () => changed(kind)] as const;
      const channel = supabase
        .channel("portal-live")
        .on(...on("student_cards", "accolades"))
        .on(...on("accolade_rarity", "accolades"))
        .on(...on("leaderboard_pulse", "activity"))
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          if (subscribedOnce) everything(); // reconnected: catch up on anything missed meanwhile
          subscribedOnce = true;
        });
      cleanup = () => void supabase.removeChannel(channel);
    };
    const start = setTimeout(connect, 1500);

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (waiting || (hiddenAt && Date.now() - hiddenAt > AWAY_MS)) {
        waiting = false;
        everything();
      }
    };
    window.addEventListener("online", everything);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(start);
      clearTimeout(timer);
      clearTimeout(notices);
      window.removeEventListener("online", everything);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanup();
    };
  }, [router]);
  return null;
}
