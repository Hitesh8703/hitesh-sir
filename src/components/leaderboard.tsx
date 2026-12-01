import Link from "next/link";
import type { LeaderboardRow, RecentCompletion } from "@/lib/leaderboard";
import type { AccoladeCard } from "@/lib/accolades/types";
import { AccoladeStrip } from "@/components/accolades";
import { CardPeek } from "@/components/card-peek";
import type { StudentCardData } from "@/components/student-card";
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

/** Leaderboard (papers viewed and completed) plus a feed of who completed what recently. */
export function Leaderboard({
  rows,
  recent,
  totalPapers,
  currentUserId,
  accolades = {},
  badgeTokens,
  cards,
}: {
  rows: LeaderboardRow[];
  recent: RecentCompletion[];
  totalPapers: number;
  currentUserId?: string;
  /** Accolades each student currently holds (shown as small circles under the name). */
  accolades?: Record<string, AccoladeCard[]>;
  /** Signed one-time tokens per student and accolade (students only). */
  badgeTokens?: Record<string, Record<string, string>>;
  /** Identity card class per student (display only; never affects ranking). */
  cards?: Record<string, StudentCardData>;
}) {
  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="card min-w-0 p-6">
        <h2 className="font-display text-xl font-semibold">Leaderboard</h2>
        <p className="text-sm text-ink-600">
          Ranked by papers completed, then papers viewed. Out of {totalPapers} papers in total.
        </p>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-ink-600">No students yet.</p>
        ) : (
          <>
            <div className="mt-5 flex items-center gap-3 px-3 text-xs font-semibold tracking-wide text-ink-500 uppercase">
              <span className="w-8 shrink-0">#</span>
              <span className="flex-1">Student</span>
              <span className="w-12 shrink-0 text-right sm:w-20">Viewed</span>
              <span className="w-12 shrink-0 text-right sm:w-20"><span className="sm:hidden">Done</span><span className="hidden sm:inline">Completed</span></span>
            </div>
            <ol className="mt-1 space-y-1">
              {rows.map((r, i) => {
                const me = r.id === currentUserId;
                const medal = r.completed > 0 || r.viewed > 0 ? MEDALS[i] : undefined;
                return (
                  <li
                    key={r.id}
                    className={`flex items-start gap-3 rounded-xl px-3 py-2 ${me ? "bg-gold-200/40 ring-1 ring-gold-300" : ""}`}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink-100 text-sm font-semibold text-ink-700">
                      {medal ?? i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex min-w-0 items-center gap-1.5 pt-1 font-medium">
                        <span className="min-w-0 truncate">
                          <Link href={`/accolades?student=${r.id}`} className="hover:text-gold-700 hover:underline" title={`See ${r.name}'s accolades and card`}>
                            <span className={cards?.[r.id] ? nameStyleClass(cards[r.id].cls) : undefined}>{r.name}</span>
                          </Link>
                          {me && <span className="ml-1.5 text-xs font-semibold text-gold-700">(you)</span>}
                        </span>
                        {cards?.[r.id] && (
                          <span className="shrink-0">
                            <CardPeek data={cards[r.id]} />
                          </span>
                        )}
                      </p>
                      <AccoladeStrip cards={accolades[r.id] ?? []} studentName={r.name} size={28} tokens={badgeTokens?.[r.id]} />
                    </div>
                    <span className="w-12 shrink-0 pt-0.5 text-right font-display text-lg font-semibold text-amber-700 sm:w-20">
                      {r.viewed}
                    </span>
                    <span className="w-12 shrink-0 pt-0.5 text-right font-display text-lg font-semibold text-emerald-700 sm:w-20">
                      {r.completed}
                    </span>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>

      <div className="card min-w-0 p-6">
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
                    <span className={cards?.[c.studentId] ? nameStyleClass(cards[c.studentId].cls) : "font-semibold"}>{c.studentName}</span> completed{" "}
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
