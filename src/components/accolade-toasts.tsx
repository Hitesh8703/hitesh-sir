"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { fetchAccoladeNotices } from "@/app/(student)/accolade-actions";

type Toast = { key: string; tone: "win" | "loss" | "summary" | "secret"; title: string; body: string; artwork?: string };

/**
 * Small notifications when the student earns or loses an accolade. Only real status
 * changes create notifications (each one is shown once). A big batch, such as the
 * initial historical backfill, is summarised in a single message instead of a flood.
 */
export function AccoladeToasts({ unseen }: { unseen: number }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [bump, setBump] = useState(0);
  const inFlight = useRef(false);

  // Something was unlocked just now (e.g. a secret path): check for news straight away.
  useEffect(() => {
    const onChange = () => setBump((b) => b + 1);
    window.addEventListener("accolades:changed", onChange);
    return () => window.removeEventListener("accolades:changed", onChange);
  }, []);

  useEffect(() => {
    if (unseen <= 0 && bump === 0) return;
    // Fetching marks notices as seen, so a fetched result must ALWAYS be shown (never
    // discarded by an effect re-run), and only one fetch may run at a time.
    if (inFlight.current) return;
    inFlight.current = true;
    fetchAccoladeNotices()
      .then((notices) => {
        if (notices.length === 0) return;
        const secrets = notices.filter((n) => n.event === "awarded" && n.secret);
        const wins = notices.filter((n) => n.event === "awarded" && !n.secret);
        const losses = notices.filter((n) => n.event === "revoked");
        const next: Toast[] = secrets.map((s) => ({
          key: `s-${s.id}`,
          tone: "secret" as const,
          title: "✦ Secret accolade discovered ✦",
          body:
            s.accoladeId === "enigma"
              ? `You found your hidden path and unlocked ${s.name}. Nobody else has your path, and it stays secret.`
              : `You unlocked ${s.name}.`,
          artwork: s.artwork,
        }));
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
      .catch(() => {})
      .finally(() => {
        inFlight.current = false;
      });
  }, [unseen, bump]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => setToasts((t) => t.slice(1)), toasts[0]?.tone === "secret" ? 15000 : 7000);
    return () => clearTimeout(timer);
  }, [toasts]);

  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 lg:bottom-4 flex flex-col items-center gap-2 px-4 sm:right-4 sm:left-auto sm:items-end" aria-live="polite">
      {toasts.slice(0, 3).map((t) => (
        <div
          key={t.key}
          role="status"
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-3 shadow-xl ring-1 ${
            t.tone === "loss"
              ? "bg-white ring-ink-200"
              : t.tone === "secret"
                ? "bg-gradient-to-br from-[#2e1065] via-[#140a2e] to-[#083344] text-[#fff] ring-2 ring-fuchsia-400/70 shadow-fuchsia-500/30"
                : "bg-ink-100 text-ink-900 ring-gold-500/50"
          }`}
        >
          {t.artwork && (
            // eslint-disable-next-line @next/next/no-img-element -- local SVG artwork
            <img src={t.artwork} alt="" width={44} height={44} className={`${t.tone === "secret" ? "size-16 animate-pulse" : "size-11"} shrink-0 rounded-full ${t.tone === "loss" ? "opacity-60 grayscale" : ""}`} />
          )}
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold ${t.tone === "loss" ? "text-ink-900" : t.tone === "secret" ? "text-[#e2c98d]" : "text-gold-700"}`}>{t.title}</p>
            <p className={`mt-0.5 text-xs ${t.tone === "loss" ? "text-ink-600" : t.tone === "secret" ? "text-[#dfe3ea]" : "text-ink-700"}`}>{t.body}</p>
            {t.tone !== "loss" && (
              <Link href="/accolades" className={`mt-1 inline-block text-xs font-semibold underline underline-offset-2 ${t.tone === "secret" ? "text-[#fff]" : "text-ink-900"}`}>
                View my accolades
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToasts((all) => all.filter((x) => x.key !== t.key))}
            className={`shrink-0 text-lg leading-none ${t.tone === "secret" ? "text-[#dfe3ea]" : "text-ink-600"}`}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
