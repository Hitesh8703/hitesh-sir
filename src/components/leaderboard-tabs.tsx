"use client";

import { useState, type ReactNode } from "react";

/** Switches between leaderboards without leaving the page. */
export function LeaderboardTabs({ tabs }: { tabs: { id: string; label: string; locked?: boolean; panel: ReactNode }[] }) {
  const [open, setOpen] = useState(tabs[0].id);
  const active = tabs.some((t) => t.id === open) ? open : tabs[0].id;
  return (
    <>
      <div role="tablist" aria-label="Leaderboards" className="mb-5 flex gap-1 rounded-xl border border-ink-200 bg-paper-dark p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`lb-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`lb-panel-${t.id}`}
            onClick={() => setOpen(t.id)}
            className={`min-h-11 flex-1 rounded-lg px-2 py-2 text-sm font-semibold transition ${
              active === t.id ? "bg-ink-200 text-gold-700 shadow-sm" : "text-ink-600 hover:text-ink-900"
            }`}
          >
            {t.label}
            {t.locked && <span className="ml-1.5 text-[11px] font-medium text-ink-500">Locked</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`lb-panel-${t.id}`} aria-labelledby={`lb-tab-${t.id}`} hidden={active !== t.id}>
          {t.panel}
        </div>
      ))}
    </>
  );
}
