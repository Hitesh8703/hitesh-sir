"use server";

import { requireStudent } from "@/lib/auth";
import { takeUnseenAccoladeEvents, type AccoladeNotice } from "@/lib/accolades/notify";

/** Returns (and marks as seen) the logged-in student's new accolade notifications. */
export async function fetchAccoladeNotices(): Promise<AccoladeNotice[]> {
  const { user } = await requireStudent();
  return takeUnseenAccoladeEvents(user.id);
}
