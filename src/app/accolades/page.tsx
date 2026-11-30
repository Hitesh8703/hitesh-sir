import type { Metadata } from "next";
import Link from "next/link";
import { isAdmin, requireUser } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/ui";
import { AccoladeCollection, VisitBeacon } from "@/components/accolades";
import { interactionToken } from "@/lib/accolades/enigma";
import { loadAccoladeBoard } from "@/lib/accolades/display";
import { loadCards } from "@/lib/cards/server";
import { CardShowcase } from "@/components/card-showcase";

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
  // Signed one-time tokens so genuine clicks by a student can be recognised (never for Hitesh).
  const tokens = !admin && selectedId ? Object.fromEntries(cards.map((c) => [c.id, interactionToken(user.id, "badge", selectedId, c.id)])) : undefined;
  const visitToken = !admin && selectedId ? interactionToken(user.id, "visit", selectedId) : undefined;
  const cardsBundle = await loadCards(board);
  const card = selectedId ? cardsBundle.cards[selectedId] : undefined;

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
        <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          {card ? (
            <div className="lg:sticky lg:top-24">
              <CardShowcase key={selectedId} data={card} own={isMe && !admin} seenClass={card.seenClass} subjects={cardsBundle.subjects} />
            </div>
          ) : (
            <div className="hidden lg:block" />
          )}
          <div className="min-w-0">
            <AccoladeCollection cards={cards} studentName={isMe ? "You" : selected.name} tokens={tokens} />
          </div>
          <VisitBeacon token={visitToken} target={selectedId!} />
        </div>
      ) : (
        <EmptyState title="No students yet" />
      )}
    </div>
  );
}
