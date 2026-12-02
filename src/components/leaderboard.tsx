import Link from "next/link";
import type { Leaderboards, LeaderboardRow } from "@/lib/leaderboard";
import type { AccoladeCard } from "@/lib/accolades/types";
import { AccoladeStrip } from "@/components/accolades";
import { CardPeek } from "@/components/card-peek";
import { CardChip } from "@/components/card-chip";
import type { StudentCardData } from "@/components/student-card";
import { LeaderboardTabs } from "@/components/leaderboard-tabs";
import { nameStyleClass } from "@/lib/cards/art";

/** Metal plate behind the numbers 1, 2 and 3. */
const PLATE = [
  "bg-gradient-to-b from-[#f3e0a6] to-[#b58b34] text-[#231a05]",
  "bg-gradient-to-b from-[#eef2f6] to-[#8f9baa] text-[#1a2028]",
  "bg-gradient-to-b from-[#e8b98a] to-[#95602f] text-[#231305]",
];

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

function Stats({ row }: { row: LeaderboardRow }) {
  return (
    <p className="shrink-0 text-sm text-ink-600">
      <strong className="font-display text-xl text-emerald-700">{row.completed}</strong> completed
      <span className="mx-2 text-ink-500" aria-hidden="true">·</span>
      <strong className="font-display text-xl text-ink-900">{row.viewed}</strong> viewed
    </p>
  );
}

/** Where the signed-in student stands, and how far the next place is. */
function YourPosition({ rows, me, anchor }: { rows: LeaderboardRow[]; me: string; anchor: string }) {
  const i = rows.findIndex((r) => r.id === me);
  if (i < 0) return null;
  const mine = rows[i], above = rows[i - 1];
  let gap = "You lead this leaderboard.";
  if (above) {
    const done = above.completed - mine.completed, seen = above.viewed - mine.viewed;
    gap =
      done > 0
        ? `${above.name} is ahead by ${done} completed.`
        : seen > 0
          ? `Level with ${above.name} on completed, who has viewed ${seen} more.`
          : `Level with ${above.name}, who got there first.`;
  }
  return (
    <a href={`#${anchor}`} className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-gold-600/50 bg-gold-100/40 px-4 py-3 hover:bg-gold-100/60">
      <span className="font-display text-2xl font-semibold text-gold-700">
        #{i + 1} <span className="font-sans text-sm font-medium text-ink-700">of {rows.length}</span>
      </span>
      <span className="min-w-0 flex-1 basis-48 text-sm text-ink-800 wrap-anywhere">
        <span className="font-semibold">Your position.</span> {gap}
      </span>
    </a>
  );
}

/** One ranking list. The student's name is the main thing in every row and is never cut off. */
function RankList({ rows, shared, id, strips = true }: { rows: LeaderboardRow[]; shared: Shared; id: string; strips?: boolean }) {
  const { currentUserId, accolades = {}, badgeTokens, cards } = shared;
  if (rows.length === 0) return <p className="mt-4 text-sm text-ink-600">No students yet.</p>;
  return (
    <>
      {currentUserId && <YourPosition rows={rows} me={currentUserId} anchor={`${id}-me`} />}
      <ol className="mt-5 space-y-2.5">
        {rows.map((r, i) => {
          const me = r.id === currentUserId;
          const card = cards?.[r.id];
          const top = i < 3 && (r.completed > 0 || r.viewed > 0);
          return (
            <li
              key={r.id}
              id={me ? `${id}-me` : undefined}
              className={`cv-row flex scroll-mt-6 items-start gap-3 rounded-2xl border p-3 sm:gap-4 sm:p-4 ${
                me ? "border-gold-600/70" : top ? "border-ink-300" : "border-ink-200/80"
              } ${top ? "bg-gradient-to-b from-(--tile-1) to-(--tile-2) sm:py-5" : "bg-paper-dark/60"}`}
            >
              <span className={`grid shrink-0 place-items-center rounded-xl font-display font-semibold ${top ? `size-12 text-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] ${PLATE[i]}` : "size-10 bg-ink-100 text-lg text-ink-700"}`}>
                <span className="sr-only">Rank </span>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <p className={`min-w-0 leading-snug font-semibold wrap-anywhere ${top ? "text-xl sm:text-2xl" : "text-lg"}`}>
                    {card || accolades[r.id] ? (
                      <Link href={`/accolades?student=${r.id}`} className="hover:underline" title={`See ${r.name}'s achievements`}>
                        <span className={card ? nameStyleClass(card.cls) : undefined}>{r.name}</span>
                      </Link>
                    ) : (
                      r.name
                    )}
                    {me && <span className="ml-2 align-middle text-sm font-semibold text-gold-700">You</span>}
                  </p>
                  <Stats row={r} />
                </div>
                {card && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                    <CardChip cls={card.cls} />
                    <CardPeek data={card} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-ink-900 ring-1 ring-ink-300 ring-inset hover:ring-gold-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500" />
                  </div>
                )}
                {strips && <AccoladeStrip cards={accolades[r.id] ?? []} studentName={r.name} size={30} tokens={badgeTokens?.[r.id]} />}
              </div>
            </li>
          );
        })}
      </ol>
    </>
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
      <RankList id="semester" rows={semester.rows} shared={shared} />
    </>
  ) : (
    <p className="text-sm text-ink-600">
      No semester is running right now.{next?.starts_at ? ` ${next.name} begins on ${day(next.starts_at)}.` : ""}
    </p>
  );

  const historicalPanel = historical ? (
    <>
      <div className="rounded-xl border border-gold-600/40 bg-ink-100 px-4 py-3 text-ink-900">
        <h3 className="font-display text-xl font-semibold text-gold-700">Historical Leaderboard</h3>
        <p className="text-sm text-ink-600">All semesters combined, never reset. {rule}</p>
      </div>
      <RankList id="historical" rows={historical.rows} shared={shared} />
    </>
  ) : (
    <div className="rounded-xl border border-dashed border-ink-300 px-5 py-12 text-center">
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
                    <RankList id={`past-${term.id}`} rows={rows} shared={shared} strips={false} />
                  </div>
                ))}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <section className="grid grid-cols-1 gap-6">
      <div className="card min-w-0 p-4 sm:p-6">
        <h2 className="sr-only">Leaderboards</h2>
        <LeaderboardTabs tabs={tabs} />
      </div>

      <div className="card min-w-0 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold">Recently completed</h2>
        {recent.length === 0 ? (
          <p className="mt-4 text-sm text-ink-600">Nobody has completed a paper yet. Be the first!</p>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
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
