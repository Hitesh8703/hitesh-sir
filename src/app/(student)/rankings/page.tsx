import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Leaderboard } from "@/components/leaderboard";
import { loadLeaderboards } from "@/lib/leaderboard";
import { heldOnly, loadAccoladeBoard, viewFor } from "@/lib/accolades/display";
import { badgeTokens, interactionToken } from "@/lib/accolades/enigma";
import { recordVisitLater } from "@/lib/accolades/tracking";
import { VisitBeacon } from "@/components/accolades";
import { loadCards } from "@/lib/cards/server";

export const metadata: Metadata = { title: "Rankings" };

export default async function RankingsPage() {
  const { user } = await requireStudent();
  await recordVisitLater(user.id, "r");
  const [boards, board, { cards }] = await Promise.all([loadLeaderboards(), loadAccoladeBoard(), loadCards()]);
  const held = heldOnly(viewFor(board, user.id));
  return (
    <div className="space-y-6">
      <PageHeader title="Rankings" />
      <Leaderboard boards={boards} currentUserId={user.id} accolades={held} badgeTokens={badgeTokens(user.id, held)} cards={cards} />
      <VisitBeacon token={interactionToken(user.id, "page", "r")} target="r" />
    </div>
  );
}
