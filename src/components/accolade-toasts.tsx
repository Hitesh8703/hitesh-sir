"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchAccoladeNotices } from "@/app/(student)/accolade-actions";

type Toast = { key: string; tone: "win" | "loss" | "summary"; title: string; body: string; artwork?: string };

/**
 * Small notifications when the student earns or loses an accolade. Only real status
 * changes create notifications (each one is shown once). A big batch, such as the
 * initial historical backfill, is summarised in a single message instead of a flood.
 */
export function AccoladeToasts({ unseen }: { unseen: number }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    if (unseen <= 0) return;
    let cancelled = false;
    fetchAccoladeNotices()
      .then((notices) => {
        if (cancelled || notices.length === 0) return;
        const wins = notices.filter((n) => n.event === "awarded");
        const losses = notices.filter((n) => n.event === "revoked");
        const next: Toast[] = [];
        if (wins.length > 3) {
          next.push({
            key: `sum-${notices[0].id}`,
            tone: "summary",
            title: `🎉 You've earned ${wins.length} accolades!`,
            body: wins.some((w) => w.via === "backfill")
              ? "They reflect the work you'd already done before accolades launched."
              : wins.map((w) => w.name).join(", "),
          });
        } else {
          for (const w of wins) {
            next.push({
              key: `w-${w.id}`,
              tone: "win",
              title: `Accolade earned: ${w.name}`,
              body: w.reason ?? (w.kind === "dynamic" ? "You meet the criteria right now." : "It's yours to keep."),
              artwork: w.artwork,
            });
          }
        }
        for (const l of losses.slice(-3)) {
          next.push({ key: `l-${l.id}`, tone: "loss", title: `Accolade lost: ${l.name}`, body: l.reason ?? "You no longer meet the criteria.", artwork: l.artwork });
        }
        setToasts((t) => [...t, ...next]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [unseen]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => setToasts((t) => t.slice(1)), 7000);
    return () => clearTimeout(timer);
  }, [toasts]);

  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:right-4 sm:left-auto sm:items-end" aria-live="polite">
      {toasts.slice(0, 3).map((t) => (
        <div
          key={t.key}
          role="status"
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-3 shadow-xl ring-1 ${
            t.tone === "loss" ? "bg-white ring-ink-200" : "bg-ink-900 text-white ring-gold-500/40"
          }`}
        >
          {t.artwork && (
            // eslint-disable-next-line @next/next/no-img-element -- local SVG artwork
            <img src={t.artwork} alt="" width={44} height={44} className={`size-11 shrink-0 rounded-full ${t.tone === "loss" ? "opacity-60 grayscale" : ""}`} />
          )}
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold ${t.tone === "loss" ? "text-ink-900" : "text-gold-300"}`}>{t.title}</p>
            <p className={`mt-0.5 text-xs ${t.tone === "loss" ? "text-ink-600" : "text-ink-200"}`}>{t.body}</p>
            {t.tone !== "loss" && (
              <Link href="/accolades" className="mt-1 inline-block text-xs font-semibold text-white underline underline-offset-2">
                View my accolades
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToasts((all) => all.filter((x) => x.key !== t.key))}
            className={`shrink-0 text-lg leading-none ${t.tone === "loss" ? "text-ink-400" : "text-ink-300"}`}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
