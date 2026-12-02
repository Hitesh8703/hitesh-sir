import Link from "next/link";
import type { Leaderboards, LeaderboardRow } from "@/lib/leaderboard";
import type { AccoladeCard } from "@/lib/accolades/types";
import { AccoladeStrip } from "@/components/accolades";
import { CardPeek } from "@/components/card-peek";
import { CardChip, type StudentCardData } from "@/components/student-card";
import { LeaderboardTabs } from "@/components/leaderboard-tabs";
import { nameStyleClass } from "@/lib/cards/art";

const MEDALS = ["🥇", "🥈", "🥉"];

function timeAgo(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

type Shared = {
  currentUserId?: string;
  /** Accolades each student currently holds (small medals under the name). */
  accolades?: Record<string, AccoladeCard[]>;
  /** Signed one-time tokens per student and accolade (students only). */
  badgeTokens?: Record<string, Record<string, string>>;
  /** Identity card per student (display only; never affects ranking). */
  cards?: Record<string, StudentCardData>;
};

/** One ranking list. The student's name is the main thing in every row and is never cut off. */
function RankList({ rows, shared, strips = true }: { rows: LeaderboardRow[]; shared: Shared; strips?: boolean }) {
  const { currentUserId, accolades = {}, badgeTokens, cards } = shared;
  if (rows.length === 0) return <p className="mt-4 text-sm text-ink-600">No students yet.</p>;
  return (
    <ol className="mt-4 divide-y divide-ink-100">
      {rows.map((r, i) => {
        const me = r.id === currentUserId;
        const card = cards?.[r.id];
        const medal = r.completed > 0 || r.viewed > 0 ? MEDALS[i] : undefined;
        return (
          <li key={r.id} className={`flex items-start gap-3 px-2 py-3 sm:px-3 ${me ? "rounded-xl bg-gold-200/40 ring-1 ring-gold-300" : ""}`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ink-100 text-sm font-semibold text-ink-700">
              <span className="sr-only">Rank {i + 1}</span>
              <span aria-hidden="true">{medal ?? i + 1}</span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
                <p className="min-w-0 text-base leading-snug font-semibold wrap-anywhere sm:text-lg">
                  {card || accolades[r.id] ? (
                    <Link href={`/accolades?student=${r.id}`} className="hover:underline" title={`See ${r.name}'s accolades`}>
                      <span className={card ? nameStyleClass(card.cls) : undefined}>{r.name}</span>
                    </Link>
                  ) : (
                    r.name
                  )}
                  {me && <span className="ml-1.5 text-xs font-semibold text-gold-700">(you)</span>}
                </p>
                <p className="shrink-0 text-sm text-ink-600">
                  <strong className="font-display text-lg text-emerald-700">{r.completed}</strong> done
                  <span className="mx-1.5 text-ink-300">·</span>
                  <strong className="font-display text-lg text-amber-700">{r.viewed}</strong> viewed
                </p>
              </div>
              {card && (
                <div className="mt-1 flex flex-wrap items-center gap-2.5">
                  <CardChip cls={card.cls} />
                  <CardPeek data={card} />
                </div>
              )}
              {strips && <AccoladeStrip cards={accolades[r.id] ?? []} studentName={r.name} size={26} tokens={badgeTokens?.[r.id]} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Semester, historical and past leaderboards (never merged), plus the recent-completions feed. */
export function Leaderboard({ boards, ...shared }: { boards: Leaderboards } & Shared) {
  const { semester, historical, next, finished, recent } = boards;
  const rule = "Ranked by papers completed, then papers viewed, then whoever got there first.";

  const semesterPanel = semester ? (
    <>
      <h3 className="font-display text-xl font-semibold">{semester.term.name} Leaderboard</h3>
      {semester.term.description && <p className="text-sm text-ink-700">{semester.term.description}</p>}
      <p className="text-sm text-ink-600">
        {rule} Out of {semester.totalPapers} papers this semester.
        {semester.ended
          ? " This semester's competition has ended."
          : semester.term.ends_at
            ? ` Ends ${day(new Date(Date.parse(semester.term.ends_at) - 1).toISOString())}.`
            : ""}
      </p>
      <RankList rows={semester.rows} shared={shared} />
    </>
  ) : (
    <p className="text-sm text-ink-600">
      No semester is running right now.{next?.starts_at ? ` ${next.name} begins on ${day(next.starts_at)}.` : ""}
    </p>
  );

  const historicalPanel = historical ? (
    <>
      <div className="rounded-xl border border-gold-600/40 bg-ink-100 px-4 py-3 text-ink-900">
        <h3 className="font-display text-xl font-semibold text-gold-300">Historical Leaderboard</h3>
        <p className="text-sm text-ink-600">All semesters combined, never reset. {rule}</p>
      </div>
      <RankList rows={historical.rows} shared={shared} />
    </>
  ) : (
    <div className="rounded-xl border border-dashed border-ink-300 px-5 py-8 text-center">
      <p className="font-display text-lg font-semibold">Historical Leaderboard is locked</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-ink-600">
        It unlocks when {next?.name ?? "the next semester"} begins{next?.starts_at ? ` on ${day(next.starts_at)}` : ""}, and will combine every
        semester from {semester?.term.name ?? "the first"} onwards.
      </p>
    </div>
  );

  const tabs = [
    { id: "semester", label: semester?.term.name ?? "Current semester", panel: semesterPanel },
    { id: "historical", label: "Historical", locked: !historical, panel: historicalPanel },
    ...(finished.length
      ? [
          {
            id: "past",
            label: "Past semesters",
            panel: (
              <div className="space-y-8">
                {finished.map(({ term, rows }) => (
                  <div key={term.id}>
                    <h3 className="font-display text-xl font-semibold">{term.name}: final standings</h3>
                    <p className="text-sm text-ink-600">Final since {day(term.finalized_at!)}.</p>
                    <RankList rows={rows} shared={shared} strips={false} />
                  </div>
                ))}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="card min-w-0 p-4 sm:p-6">
        <h2 className="sr-only">Leaderboards</h2>
        <LeaderboardTabs tabs={tabs} />
      </div>

      <div className="card min-w-0 self-start p-6">
        <h2 className="font-display text-xl font-semibold">Recently completed</h2>
        {recent.length === 0 ? (
          <p className="mt-4 text-sm text-ink-600">Nobody has completed a paper yet. Be the first!</p>
        ) : (
          <ul className="mt-5 space-y-4">
            {recent.map((c, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500" />
                <div className="min-w-0">
                  <p>
                    <span className={shared.cards?.[c.studentId] ? nameStyleClass(shared.cards[c.studentId].cls) : "font-semibold"}>{c.studentName}</span> completed{" "}
                    <span className="font-medium">{c.paperTitle}</span>
                  </p>
                  <p className="text-xs text-ink-500">
                    {c.subjectName && `${c.subjectName} · `}
                    {timeAgo(c.completedAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
