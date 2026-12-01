"use server";

import { requireStudent } from "@/lib/auth";
import { markSeenFor } from "@/lib/cards/server";

/** Records that the student has seen their current card class (ends the one-time reveal). */
export async function markCardSeen(): Promise<void> {
  const { user } = await requireStudent();
  await markSeenFor(user.id);
}
