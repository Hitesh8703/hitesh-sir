import Link from "next/link";
import { EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { CardShowcase } from "@/components/card-showcase";
import { EvolutionGate } from "@/components/evolution-gate";
import { CardPeek } from "@/components/card-peek";
import { CardChip } from "@/components/card-chip";
import { ThemeToggle } from "@/components/theme-toggle";
import { RarityMedal, RarityPill } from "@/components/rarity-medal";
import { loadActivity, loadEvolutions } from "@/lib/activity";
import { loadCards } from "@/lib/cards/server";
import { loadLeaderboards, type LeaderboardRow } from "@/lib/leaderboard";
import { createAdminClient } from "@/lib/supabase/admin";
import { percent } from "@/lib/format";
import { CLASS_STYLE, nameStyleClass, type CardClass } from "@/lib/cards/art";

const title = (c: CardClass) => CLASS_STYLE[c].name.charAt(0) + CLASS_STYLE[c].name.slice(1).toLowerCase();
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/** A student's own profile. Call only for the verified signed-in student. */
export async function ProfileView({ userId }: { userId: string }) {
  const [{ cards }, boards, evolutions, activity, { data: classRows }] = await Promise.all([
    loadCards(),
    loadLeaderboards(),
    loadEvolutions(userId),
    loadActivity(userId, 1),
    createAdminClient().from("card_classes").select("class, min_distinct").order("sort_order"),
  ]);
  const card = cards[userId];
  if (!card) {
    return (
      <div className="space-y-6">
        <PageHeader title="Player Profile" />
        <EmptyState title="Your card is being prepared">It appears shortly after you first use the portal. Reload this page in a few minutes.</EmptyState>
      </div>
    );
  }
  const classes = (classRows ?? []) as { class: CardClass; min_distinct: number }[];
  const at = classes.findIndex((c) => c.class === card.cls);
  const next = classes[at + 1];
  const from = classes[at]?.min_distinct ?? 0;
  const reached = new Map(evolutions.map((e) => [e.cls, e]));

  const place = (rows: LeaderboardRow[] | undefined) => {
    const i = rows?.findIndex((r) => r.id === userId) ?? -1;
    return i < 0 || !rows ? null : { rank: i + 1, of: rows.length, done: rows[i].completed, viewed: rows[i].viewed };
  };
  const performance = [
    ...(boards.semester ? [{ name: boards.semester.term.name, p: place(boards.semester.rows) }] : []),
    ...(boards.historical ? [{ name: "All time", p: place(boards.historical.rows) }] : []),
    ...boards.finished.map((f) => ({ name: `${f.term.name}, final`, p: place(f.rows) })),
  ];
  const stats = [
    ["Question papers completed", card.papers],
    ["Study materials completed", card.materials],
    ["Different accolades earned", card.distinct],
    ["Card serial", `HS-26-${card.serial}`],
    ["Joined the portal", card.joinedAt ? day(card.joinedAt) : "Not recorded"],
    ["Last activity", activity[0] ? day(activity[0].at) : "None yet"],
  ] as const;

  return (
    <div className="space-y-7">
      <PageHeader title="Player Profile" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-10">
        <div className="relative isolate flex flex-col items-center gap-6 lg:sticky lg:top-10">
          {/* A quiet pool of the class's own light behind the card */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 -top-6 -z-10 h-[460px]"
            style={{ background: `radial-gradient(60% 55% at 50% 45%, ${CLASS_STYLE[card.cls].accent}2e, transparent 75%)` }}
          />
          <CardShowcase data={card} />
          <EvolutionGate data={card} seenClass={card.seenClass} pending={card.evolved} />
          <CardPeek data={card} label="View full-size card" className="btn btn-outline" />
        </div>

        <div className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="min-w-0 font-display text-2xl font-semibold wrap-anywhere">
                <span className={nameStyleClass(card.cls)}>{card.name}</span>
              </h2>
              <CardChip cls={card.cls} />
            </div>
            {next ? (
              <>
                <p className="mt-4 mb-2.5 text-ink-700">
                  <strong className="text-ink-900">{Math.max(0, next.min_distinct - card.distinct)} more</strong> different accolades to reach {title(next.class)}.
                </p>
                <ProgressBar value={percent(card.distinct - from, next.min_distinct - from)} tone="green" />
                <p className="mt-2 flex justify-between text-sm text-ink-600">
                  <span>{title(card.cls)} {from}</span>
                  <span>{title(next.class)} {next.min_distinct}</span>
                </p>
              </>
            ) : (
              <p className="mt-4 text-ink-700">You hold the highest class there is.</p>
            )}
          </section>

          {performance.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-xl font-semibold">Performance</h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {performance.map(({ name, p }) => (
                  <li key={name} className="card p-5">
                    <p className="text-sm text-ink-600">{name}</p>
                    {p ? (
                      <>
                        <p className="mt-1 font-display text-3xl font-semibold text-gold-700">
                          #{p.rank} <span className="font-sans text-sm font-normal text-ink-600">of {p.of}</span>
                        </p>
                        <p className="mt-1 text-sm text-ink-700">{p.done} completed, {p.viewed} viewed</p>
                      </>
                    ) : (
                      <p className="mt-1 font-medium">Not taking part</p>
                    )}
                  </li>
                ))}
              </ul>
              {!boards.historical && <p className="mt-3 text-sm text-ink-600">All-time performance appears when {boards.next?.name ?? "the next semester"} begins.</p>}
            </section>
          )}

          <section>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-semibold">Rarest accolades</h2>
              <Link href="/accolades" className="shrink-0 py-1 text-sm font-semibold text-gold-700 hover:underline">
                All achievements
              </Link>
            </div>
            <div className="card px-5 py-2">
              {card.medals.length === 0 ? (
                <p className="py-3 text-ink-600">Earn your first accolade and it appears here and on your card.</p>
              ) : (
                <ul className="divide-y divide-ink-200">
                  {card.medals.map((m) => (
                    <li key={m.id} className="flex items-center gap-4 py-4">
                      <RarityMedal src={m.artwork} alt="" size={60} rarity={m.rarity} />
                      <div className="min-w-0">
                        <p className="mb-1.5 font-semibold wrap-anywhere">{m.name}</p>
                        <RarityPill rarity={m.rarity} className="acc-pill-sm" />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Statistics</h2>
            <dl className="card divide-y divide-ink-200 px-5 py-1.5">
              {stats.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-3">
                  <dt className="text-ink-600">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Card evolution</h2>
            <ol className="card divide-y divide-ink-200 px-5 py-1.5">
              {classes.map((c, i) => {
                const e = reached.get(c.class);
                const done = i <= at;
                return (
                  <li key={c.class} aria-current={i === at ? "step" : undefined} className={`flex min-h-14 items-center gap-4 py-2.5 ${done ? "" : "opacity-60"}`}>
                    <span className={`size-3 shrink-0 rotate-45 border-2 ${i === at ? "border-gold-500 bg-gold-500" : done ? "border-emerald-500 bg-emerald-500" : "border-ink-300"}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <CardChip cls={c.class} />
                      {i === at && <span className="ml-2 text-xs font-semibold text-gold-700">Current</span>}
                    </span>
                    <span className="text-right text-sm text-ink-600">
                      <span className="block">{c.min_distinct === 0 ? "Starting class" : `${c.min_distinct} accolades`}</span>
                      {done && e && <span className="block text-ink-700">Reached {day(e.at)}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Appearance</h2>
            <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="min-w-0 flex-1 basis-48 text-ink-600">Your choice is kept with your account, on every device you use.</p>
              <ThemeToggle label="shown" className="btn btn-outline min-h-12" />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
