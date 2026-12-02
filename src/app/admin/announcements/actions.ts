"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/types";

/** Creates an announcement, or updates it when an id is sent. */
export async function saveAnnouncement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const until = String(formData.get("until") ?? "");
  if (!title) return { error: "Please write a title." };
  if (title.length > 120) return { error: "The title is too long (120 characters at most)." };
  if (body.length > 2000) return { error: "The message is too long (2,000 characters at most)." };
  let expires_at: string | null = null;
  if (until) {
    // Shown until the end of that day, India time.
    const t = /^\d{4}-\d{2}-\d{2}$/.test(until) ? Date.parse(`${until}T23:59:59+05:30`) : NaN;
    if (Number.isNaN(t)) return { error: "Please choose a valid date." };
    expires_at = new Date(t).toISOString();
  }
  const row = { title, body, pinned: formData.get("pinned") === "on", expires_at, updated_at: new Date().toISOString() };
  const db = createAdminClient();
  const { error } = id ? await db.from("announcements").update(row).eq("id", id) : await db.from("announcements").insert(row);
  if (error) return { error: "Could not save. Has supabase/announcements.sql been run?" };
  revalidatePath("/", "layout");
  return { success: id ? "Saved." : "Announcement published." };
}

export async function deleteAnnouncement(formData: FormData) {
  await requireAdmin();
  await createAdminClient().from("announcements").delete().eq("id", String(formData.get("id") ?? ""));
  revalidatePath("/", "layout");
}
