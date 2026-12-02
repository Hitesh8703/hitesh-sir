import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth";
import { EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { CardShowcase } from "@/components/card-showcase";
import { CardPeek } from "@/components/card-peek";
import { CardChip } from "@/components/student-card";
import { loadAccoladeBoard } from "@/lib/accolades/display";
import { loadActivity, loadEvolutions } from "@/lib/activity";
import { loadCards } from "@/lib/cards/server";
import { loadLeaderboards, type LeaderboardRow } from "@/lib/leaderboard";
import { createAdminClient } from "@/lib/supabase/admin";
import { percent } from "@/lib/format";
import { CLASS_STYLE, type CardClass } from "@/lib/cards/art";

export const metadata: Metadata = { title: "Player Profile" };

const title = (c: CardClass) => CLASS_STYLE[c].name.charAt(0) + CLASS_STYLE[c].name.slice(1).toLowerCase();
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

export default async function ProfilePage() {
  const { user } = await requireStudent();
  const [board, boards, evolutions, activity, { data: classRows }] = await Promise.all([
    loadAccoladeBoard(),
    loadLeaderboards(),
    loadEvolutions(user.id),
    loadActivity(user.id, 1),
    createAdminClient().from("card_classes").select("class, min_distinct").order("sort_order"),
  ]);
  const { cards } = await loadCards(board);
  const card = cards[user.id];
  if (!card) {
    return (
      <div className="space-y-6">
        <PageHeader title="Player Profile" />
        <EmptyState title="Your card is being prepared">It appears after your first visit. Reload this page in a minute.</EmptyState>
      </div>
    );
  }
  const classes = (classRows ?? []) as { class: CardClass; min_distinct: number }[];
  const at = classes.findIndex((c) => c.class === card.cls);
  const next = classes[at + 1];
  const from = classes[at]?.min_distinct ?? 0;

  const place = (rows: LeaderboardRow[] | undefined) => {
    const i = rows?.findIndex((r) => r.id === user.id) ?? -1;
    return i < 0 || !rows ? null : { rank: i + 1, of: rows.length, done: rows[i].completed, viewed: rows[i].viewed };
  };
  const performance = [
    ...(boards.semester ? [{ name: boards.semester.term.name, p: place(boards.semester.rows) }] : []),
    ...(boards.historical ? [{ name: "All time", p: place(boards.historical.rows) }] : []),
    ...boards.finished.map((f) => ({ name: `${f.term.name} (final)`, p: place(f.rows) })),
  ];
  const stats = [
    ["Question papers completed", card.papers],
    ["Study materials completed", card.materials],
    ["Different accolades earned", card.distinct],
    ["Joined", card.joinedAt ? day(card.joinedAt) : "Not recorded"],
    ["Last activity", activity[0] ? day(activity[0].at) : "None yet"],
  ] as const;

  return (
    <div className="space-y-8">
      <PageHeader title="Player Profile" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col items-center gap-5 lg:sticky lg:top-10">
          <CardShowcase data={card} own seenClass={card.seenClass} />
          <CardPeek data={card} label="View full size" />
        </div>

        <div className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold">Card class</h2>
              <CardChip cls={card.cls} />
            </div>
            {next ? (
              <>
                <p className="mt-4 mb-2 text-ink-700">
                  <strong className="text-ink-900">{Math.max(0, next.min_distinct - card.distinct)} more</strong> different accolades to reach {title(next.class)} ({next.min_distinct}).
                </p>
                <ProgressBar value={percent(card.distinct - from, next.min_distinct - from)} />
              </>
            ) : (
              <p className="mt-4 text-ink-700">You hold the highest class there is.</p>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold">Evolution history</h2>
            <ol className="mt-4 space-y-3">
              {evolutions.map((e) => (
                <li key={e.cls} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <CardChip cls={e.cls} />
                  <span className="text-sm text-ink-600">
                    {e.cls === "bronze" ? "Starting class" : `${e.count} accolades`} · {day(e.at)}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold">Statistics</h2>
            <dl className="mt-3 divide-y divide-ink-200">
              {stats.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-ink-600">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold">Performance</h2>
            <dl className="mt-3 divide-y divide-ink-200">
              {performance.map(({ name, p }) => (
                <div key={name} className="flex flex-wrap justify-between gap-x-4 py-2.5">
                  <dt className="text-ink-600">{name}</dt>
                  <dd className="font-semibold">{p ? `#${p.rank} of ${p.of} · ${p.done} done · ${p.viewed} viewed` : "Not taking part"}</dd>
                </div>
              ))}
            </dl>
            {!boards.historical && <p className="mt-2 text-sm text-ink-500">All-time performance appears when {boards.next?.name ?? "the next semester"} begins.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
