import type { Metadata } from "next";
import Link from "next/link";
import { isAdmin, requireUser } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/ui";
import { VisitBeacon } from "@/components/accolades";
import { AccoladeCollection } from "@/components/accolade-collection";
import { interactionToken } from "@/lib/accolades/enigma";
import { loadAccoladeBoard, viewFor } from "@/lib/accolades/display";
import { SmallMark } from "@/components/small-mark";
import { loadCards } from "@/lib/cards/server";
import { CardPeek } from "@/components/card-peek";
import { CardChip } from "@/components/card-chip";
import { nameStyleClass } from "@/lib/cards/art";

export const metadata: Metadata = { title: "Achievements" };

export default async function AccoladesPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const { user, profile } = await requireUser();
  const { student } = await searchParams;
  const [fullBoard, { cards: idCards }] = await Promise.all([loadAccoladeBoard(), loadCards()]);

  const admin = isAdmin(profile);
  const board = viewFor(fullBoard, user.id, admin);
  if (!board.installed || !board.initialized) {
    return (
      <div className="space-y-8">
        <PageHeader title="Achievements are coming soon" />
        <EmptyState title="Not switched on yet">Hitesh is setting up accolades. Check back shortly.</EmptyState>
      </div>
    );
  }

  // Default: your own collection (students). Hitesh starts at the top student.
  const fallback = admin ? board.students[0]?.id : user.id;
  const selectedId = board.students.some((s) => s.id === student) ? student! : fallback;
  const selected = board.students.find((s) => s.id === selectedId);
  const cards = selectedId ? (board.cards[selectedId] ?? []) : [];
  const isMe = selectedId === user.id;
  // Signed one-time tokens so genuine clicks by a student can be recognised (never for Hitesh).
  const tokens = !admin && selectedId ? Object.fromEntries(cards.map((c) => [c.id, interactionToken(user.id, "badge", selectedId, c.id)])) : undefined;
  const visitToken = !admin && selectedId ? interactionToken(user.id, "visit", selectedId) : undefined;
  const card = selectedId ? idCards[selectedId] : undefined;
  const held = cards.filter((c) => c.held).length;
  const ever = cards.filter((c) => c.everEarned).length;
  // Yourself first, then everyone else in leaderboard order.
  const people = [...board.students].sort((a, b) => Number(b.id === user.id) - Number(a.id === user.id) || a.rank - b.rank);

  return (
    <div className="space-y-7">
      <PageHeader title="Achievements" />

      <nav aria-label="Choose whose collection to see" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <ul className="flex w-max gap-2 py-1">
          {people.map((s) => (
            <li key={s.id}>
              <Link
                href={`/accolades?student=${s.id}`}
                aria-current={s.id === selectedId ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap ring-1 ring-inset ${
                  s.id === selectedId ? "bg-gold-500 text-[#14120a] ring-gold-500" : "bg-white text-ink-700 ring-ink-300 hover:ring-gold-600"
                }`}
              >
                {s.id === user.id ? "You" : s.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {selected ? (
        <>
          <section className="card flex flex-wrap items-center justify-between gap-x-8 gap-y-5 p-5 sm:p-6">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-semibold wrap-anywhere">
                {isMe ? "Your collection" : <span className={card ? nameStyleClass(card.cls) : undefined}>{selected.name}</span>}
              </h2>
              {card && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <CardChip cls={card.cls} />
                  <CardPeek data={card} />
                </div>
              )}
            </div>
            <dl className="flex gap-7">
              <div>
                <dt className="text-sm text-ink-600">Held now</dt>
                <dd className="font-display text-3xl font-semibold text-gold-700">{held}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-600">Ever earned</dt>
                <dd className="font-display text-3xl font-semibold">{ever}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-600">Still locked</dt>
                <dd className="font-display text-3xl font-semibold">{cards.length - ever}</dd>
              </div>
            </dl>
          </section>
          <AccoladeCollection key={selectedId} cards={cards} studentName={isMe ? "You" : selected.name} tokens={tokens} />
          {!admin && <SmallMark token={interactionToken(user.id, "mark", "b")} />}
          <VisitBeacon token={visitToken} target={selectedId!} />
        </>
      ) : (
        <EmptyState title="No students yet" />
      )}
    </div>
  );
}
