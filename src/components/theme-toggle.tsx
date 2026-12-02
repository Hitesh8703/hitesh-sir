"use client";

import { useLayoutEffect } from "react";
import type { ThemePref, UserTheme } from "@/lib/theme";

let timer: ReturnType<typeof setTimeout> | undefined;
let unsaved: ThemePref | undefined;
/** Keeps the choice with the account, quietly and only once the person has settled on one. */
function save() {
  clearTimeout(timer);
  if (!unsaved) return;
  const body = JSON.stringify(unsaved);
  unsaved = undefined;
  void fetch("/api/theme", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
}

function change() {
  const api = window.hsTheme;
  if (!api) return;
  const go = () => {
    const { scope, pref } = api.toggle();
    if (scope === "guest") return;
    unsaved = pref;
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  };
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) go();
  else document.startViewTransition(go).ready.catch(() => {});
}

/** Saves a choice that is still waiting, then forgets who was signed in on this device. */
export function leaveTheme() {
  save();
  window.hsTheme?.signedOut();
}

export function ThemeToggle({ className = "", label }: { className?: string; label?: "shown" | "hidden" }) {
  // Soft navigation between signed-out and signed-in pages changes whose choice applies.
  useLayoutEffect(() => {
    window.hsTheme?.apply();
    addEventListener("pagehide", save);
    return () => removeEventListener("pagehide", save);
  }, []);
  const text = label === "shown" ? "" : "sr-only";
  const svg = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
  return (
    <button type="button" onClick={change} className={className || "grid size-11 shrink-0 place-items-center rounded-xl text-ink-600 hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-gold-500"}>
      <svg {...svg} className="to-light size-6 shrink-0">
        <path d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
      </svg>
      <svg {...svg} className="to-dark size-6 shrink-0">
        <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.2 8.2 0 1 0 20 14.2z" />
      </svg>
      <span className={`to-light ${text}`}>
        <span className="sr-only">Switch to </span>
        <span className={label === "shown" ? "capitalize" : ""}>light mode</span>
      </span>
      <span className={`to-dark ${text}`}>
        <span className="sr-only">Switch to </span>
        <span className={label === "shown" ? "capitalize" : ""}>dark mode</span>
      </span>
    </button>
  );
}

/** Applies the signed-in person's theme: before painting on a full load, and on soft navigation. */
export function ThemeSync({ theme }: { theme: UserTheme }) {
  const { key, pref } = theme;
  useLayoutEffect(() => window.hsTheme?.sync(key, pref), [key, pref]);
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: `hsTheme.sync(${JSON.stringify(key)},${JSON.stringify(pref)})` }}
    />
  );
}
