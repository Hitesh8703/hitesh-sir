import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireStudent } from "@/lib/auth";
import { EmptyState, ProgressBar } from "@/components/ui";
import { percent } from "@/lib/format";
import { loadStudentData } from "../data";
import { PaperCard } from "../paper-card";
import { loadLeaderboards } from "@/lib/leaderboard";
import { loadAccoladeBoard } from "@/lib/accolades/display";
import { loadCards } from "@/lib/cards/server";
import { loadActivity, loadAnnouncements, type Activity } from "@/lib/activity";
import { EvolutionGate } from "@/components/evolution-gate";
import { CardChip } from "@/components/card-chip";
import { AccoladeArt } from "@/components/accolades";
import { RarityPill } from "@/components/rarity-medal";

export const metadata: Metadata = { title: "Dashboard" };

const DOT: Record<Activity["kind"], string> = { viewed: "bg-ink-400", completed: "bg-emerald-500", accolade: "bg-gold-500", evolution: "bg-ink-900" };

function when(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function greeting() {
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }));
  return hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {href && (
        <Link href={href} className="shrink-0 py-1 text-sm font-semibold text-gold-700 hover:underline">
          {link}
        </Link>
      )}
    </div>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user, profile } = await requireStudent();
  const { q = "" } = await searchParams;
  const query = q.trim().toLowerCase();
  // The student's own essentials first; class-wide sections follow as they are ready.
  void loadCards();
  const { subjects, allPapers, summary } = await loadStudentData(user.id);
  const classmates = Math.max(0, summary.students - 1);
  const results = query ? allPapers.filter((p) => p.title.toLowerCase().includes(query) || p.subject_name.toLowerCase().includes(query)) : [];
  const continueWith = allPapers.filter((p) => p.status === "in_progress").slice(0, 3);
  const rate = percent(summary.completed, summary.total);
  const doneOf = (kind: string) => allPapers.filter((p) => p.kind === kind && p.status === "completed").length;

  return (
    <div className="space-y-9">
      <Suspense>
        <Evolution userId={user.id} />
      </Suspense>

      <header className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-5 p-5 sm:p-7">
        <div className="min-w-0">
          <p className="text-ink-600">{greeting()},</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">{profile.full_name || "Student"}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-600">
            <Suspense fallback={<span className="h-5">&nbsp;</span>}>
              <Badge userId={user.id} />
            </Suspense>
          </div>
        </div>
        <Link href="/profile" className="btn btn-outline w-full sm:w-auto">
          Player Profile
        </Link>
      </header>

      <form action="/dashboard" className="flex gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Search papers or subjects" className="input min-w-0 flex-1" aria-label="Search papers or subjects" />
        <button type="submit" className="btn btn-outline px-4">
          Search
        </button>
        {query && (
          <Link href="/dashboard" className="btn btn-ghost px-3">
            Clear
          </Link>
        )}
      </form>

      {query ? (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold">
            {results.length} {results.length === 1 ? "result" : "results"} for “{q}”
          </h2>
          {results.length === 0 ? (
            <EmptyState title="Nothing found">Try a different word, or browse Subjects.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {results.map((p) => (
                <PaperCard key={p.id} paper={p} classmates={classmates} showSubject />
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <Suspense>
            <Announcements />
          </Suspense>

          <Suspense fallback={<Block className="h-72 sm:h-56" />}>
            <Standing userId={user.id} papers={doneOf("question_paper")} materials={doneOf("study_material")} inProgress={summary.inProgress} />
          </Suspense>

          <div className="grid grid-cols-1 gap-9 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
            <section className="min-w-0">
              <SectionHead title="Progress" href="/subjects" link="Open Subjects" />
              <div className="card p-5 sm:p-6">
                <div className="flex items-end justify-between gap-4">
                  <p className="text-ink-700">
                    <strong className="text-ink-900">{summary.completed}</strong> of {summary.total} resources completed
                  </p>
                  <p className="font-display text-3xl font-semibold text-emerald-700">{rate}%</p>
                </div>
                <div className="mt-3">
                  <ProgressBar value={rate} tone="green" />
                </div>
                <ul className="mt-6 space-y-1">
                  {subjects.map((s) => {
                    const done = s.papers.filter((p) => p.status === "completed").length;
                    return (
                      <li key={s.id}>
                        <Link href={`/subjects/${s.id}`} className="-mx-2 block rounded-lg px-2 py-2.5 hover:bg-ink-100">
                          <span className="mb-1.5 flex justify-between gap-3 text-sm">
                            <span className="min-w-0 font-medium wrap-anywhere">{s.name}</span>
                            <span className="shrink-0 text-ink-600">
                              {done}/{s.papers.length}
                            </span>
                          </span>
                          <ProgressBar value={percent(done, s.papers.length)} tone="green" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>

            <section className="min-w-0">
              <SectionHead title="Recent achievements" href="/accolades" link="All achievements" />
              <div className="card p-3 sm:p-4">
                <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-ink-100" />}>
                  <Earned userId={user.id} />
                </Suspense>
              </div>
            </section>
          </div>

          {continueWith.length > 0 && (
            <section>
              <SectionHead title="Continue where you left off" />
              <ul className="space-y-3">
                {continueWith.map((p) => (
                  <PaperCard key={p.id} paper={p} classmates={classmates} showSubject />
                ))}
              </ul>
            </section>
          )}

          <section>
            <SectionHead title="Recent activity" />
            <div className="card p-5 sm:p-6">
              <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-ink-100" />}>
                <RecentActivity userId={user.id} />
              </Suspense>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Block({ className }: { className: string }) {
  return <div className={`card animate-pulse ${className}`} role="status" aria-label="Loading" />;
}

async function Evolution({ userId }: { userId: string }) {
  const card = (await loadCards()).cards[userId];
  return card ? <EvolutionGate data={card} seenClass={card.seenClass} pending={card.evolved} /> : null;
}

async function Badge({ userId }: { userId: string }) {
  const [boards, { cards }] = await Promise.all([loadLeaderboards(), loadCards()]);
  return (
    <>
      {boards.semester && <span>{boards.semester.term.name}</span>}
      {cards[userId] && <CardChip cls={cards[userId].cls} />}
    </>
  );
}

async function Standing({ userId, papers, materials, inProgress }: { userId: string; papers: number; materials: number; inProgress: number }) {
  const [boards, { cards }] = await Promise.all([loadLeaderboards(), loadCards()]);
  const rank = boards.semester?.rows.findIndex((r) => r.id === userId) ?? -1;
  const standing = [
    { label: "Semester rank", value: rank >= 0 ? `#${rank + 1}` : "–", hint: rank >= 0 ? `of ${boards.semester!.rows.length} students` : "Not taking part" },
    { label: "Accolades", value: cards[userId]?.distinct ?? 0, hint: "different types earned" },
    { label: "Question papers", value: papers, hint: "completed" },
    { label: "Study materials", value: materials, hint: "completed" },
    { label: "In progress", value: inProgress, hint: "opened, not finished" },
  ];
  return (
    <section aria-labelledby="standing">
      <h2 id="standing" className="mb-4 font-display text-xl font-semibold">
        Academic standing
      </h2>
      <dl className="card grid grid-cols-2 overflow-hidden sm:grid-cols-3 lg:grid-cols-5">
        {standing.map((s, i) => (
          <div key={s.label} className={`-mt-px -ml-px border-t border-l border-ink-200 p-4 sm:p-5 ${i === 0 ? "col-span-2 sm:col-span-1" : ""}`}>
            <dt className="text-sm text-ink-600">{s.label}</dt>
            <dd className={`mt-1 font-display text-3xl font-semibold ${i === 0 ? "text-gold-700" : ""}`}>{s.value}</dd>
            <dd className="text-xs text-ink-500">{s.hint}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

async function Announcements() {
  const announcements = await loadAnnouncements();
  if (announcements.length === 0) return null;
  return (
    <section>
      <SectionHead title="Announcements" />
      <ul className="space-y-3">
        {announcements.map((a) => (
          <li key={a.id} className={`card p-5 ${a.pinned ? "border-gold-600/60!" : ""}`}>
            <h3 className="text-lg font-semibold wrap-anywhere">{a.title}</h3>
            {a.body && <p className="mt-1 whitespace-pre-line text-ink-700 wrap-anywhere">{a.body}</p>}
            <p className="mt-2 text-xs text-ink-500">{when(a.created_at)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Earned({ userId }: { userId: string }) {
  const board = await loadAccoladeBoard();
  const earned = (board.cards[userId] ?? [])
    .filter((c) => c.everEarned)
    .sort((a, b) => (b.lastEarnedAt ?? "").localeCompare(a.lastEarnedAt ?? ""))
    .slice(0, 3);
  return (
    <>
                {earned.length === 0 ? (
                  <p className="p-3 text-ink-600">No accolades yet. Complete your first question paper to begin.</p>
                ) : (
                  <ul className="divide-y divide-ink-200">
                    {earned.map((c) => (
                      <li key={c.id} className="flex items-center gap-4 px-2 py-4">
                        <AccoladeArt card={c} size={60} />
                        <div className="min-w-0">
                          <p className="font-semibold">{c.name}</p>
                          <p className="mt-0.5 mb-1.5 text-xs text-ink-500">{c.lastEarnedAt && when(c.lastEarnedAt)}</p>
                          <RarityPill rarity={c.rarity} className="acc-pill-sm" />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
    </>
  );
}

async function RecentActivity({ userId }: { userId: string }) {
  const activity = await loadActivity(userId);
  return (
    <>
              {activity.length === 0 ? (
                <p className="text-ink-600">Open your first paper and it will appear here.</p>
              ) : (
                <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-ink-200">
                  {activity.map((a) => (
                    <li key={a.key} className="relative flex gap-4 pl-7">
                      <span className={`absolute top-1.5 left-0 size-[11px] rounded-full ring-4 ring-(--surface-1) ${DOT[a.kind]}`} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium wrap-anywhere">{a.text}</p>
                        <p className="text-sm text-ink-600">
                          {a.detail} · {when(a.at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
    </>
  );
}
