"use server";

import { revalidatePath } from "next/cache";
import { requireStudent } from "@/lib/auth";
import { markSeenFor, setStrongSubjectFor } from "@/lib/cards/server";

/** The student picks (or clears) their own Strong Subject. Nothing else on the card is editable. */
export async function setStrongSubject(subjectId: string | null): Promise<{ error?: string }> {
  const { user } = await requireStudent();
  const id = subjectId && /^[0-9a-f-]{36}$/i.test(subjectId) ? subjectId : null;
  const res = await setStrongSubjectFor(user.id, id);
  revalidatePath("/", "layout");
  return res;
}

/** Records that the student has seen their current card class (ends the one-time reveal). */
export async function markCardSeen(): Promise<void> {
  const { user } = await requireStudent();
  await markSeenFor(user.id);
}
