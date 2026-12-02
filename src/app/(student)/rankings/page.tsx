import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Leaderboard } from "@/components/leaderboard";
import { loadLeaderboards } from "@/lib/leaderboard";
import { heldOnly, loadAccoladeBoard } from "@/lib/accolades/display";
import { badgeTokens } from "@/lib/accolades/enigma";
import { loadCards } from "@/lib/cards/server";

export const metadata: Metadata = { title: "Rankings" };

export default async function RankingsPage() {
  const { user } = await requireStudent();
  const [boards, board] = await Promise.all([loadLeaderboards(), loadAccoladeBoard()]);
  const { cards } = await loadCards(board);
  const held = heldOnly(board);
  return (
    <div className="space-y-6">
      <PageHeader title="Rankings" />
      <Leaderboard boards={boards} currentUserId={user.id} accolades={held} badgeTokens={badgeTokens(user.id, held)} cards={cards} />
    </div>
  );
}
