"use server";

import { requireStudent } from "@/lib/auth";
import { takeUnseenAccoladeEvents, type AccoladeNotice } from "@/lib/accolades/notify";
import { acceptInteraction } from "@/lib/accolades/enigma";

/** Returns (and marks as seen) the logged-in student's new accolade notifications. */
export async function fetchAccoladeNotices(): Promise<AccoladeNotice[]> {
  const { user } = await requireStudent();
  return takeUnseenAccoladeEvents(user.id);
}

/**
 * Called by the browser when the student actually opens an accolade or a collection.
 * The token was signed by the server for this student and can be used once only.
 * The answer only says whether something new was unlocked — never why.
 */
export async function reportInteraction(token: string): Promise<{ unlocked: boolean }> {
  const { user } = await requireStudent();
  return acceptInteraction(user.id, token);
}
