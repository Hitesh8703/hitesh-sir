import type { Metadata } from "next";
import Link from "next/link";
import { isAdmin, requireUser } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/ui";
import { AccoladeCollection } from "@/components/accolades";
import { loadAccoladeBoard } from "@/lib/accolades/display";

export const metadata: Metadata = { title: "Accolades" };

export default async function AccoladesPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const { user, profile } = await requireUser();
  const { student } = await searchParams;
  const board = await loadAccoladeBoard();

  if (!board.installed || !board.initialized) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Accolades" title="Accolades are coming soon" />
        <EmptyState title="Not switched on yet">Hitesh Sir is setting up accolades. Check back shortly.</EmptyState>
      </div>
    );
  }

  const admin = isAdmin(profile);
  // Default: your own collection (students). Hitesh starts at the top student.
  const fallback = admin ? board.students[0]?.id : user.id;
  const selectedId = board.students.some((s) => s.id === student) ? student! : fallback;
  const selected = board.students.find((s) => s.id === selectedId);
  const cards = selectedId ? (board.cards[selectedId] ?? []) : [];
  const isMe = selectedId === user.id;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Accolades"
        title={selected ? (isMe ? "My accolades" : `${selected.name}'s accolades`) : "Accolades"}
        description={
          selected
            ? `Rank ${selected.rank} on the leaderboard · ${cards.filter((c) => c.held).length} held · ${cards.filter((c) => c.everEarned).length} of ${cards.length} ever earned. Tap any accolade for details.`
            : undefined
        }
      />

      <nav aria-label="Choose a student" className="flex flex-wrap gap-2">
        {board.students.map((s) => (
          <Link
            key={s.id}
            href={`/accolades?student=${s.id}`}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition ${
              s.id === selectedId ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-700 ring-ink-200 hover:ring-ink-400"
            }`}
          >
            #{s.rank} {s.id === user.id ? "You" : s.name}
          </Link>
        ))}
      </nav>

      {selected ? (
        <AccoladeCollection cards={cards} studentName={isMe ? "You" : selected.name} />
      ) : (
        <EmptyState title="No students yet" />
      )}
    </div>
  );
}
