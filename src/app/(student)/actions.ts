"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireStudent } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAccoladeEngine } from "@/lib/accolades/engine";

/**
 * Students update ONLY their own progress: the server verifies the student and
 * writes only that student's row. Students have no direct write access at all.
 */
export async function setPaperProgress(formData: FormData) {
  const { user } = await requireStudent();
  const paperId = String(formData.get("paperId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (status !== "completed" && status !== "in_progress") return;

  // Trusted server code, always scoped to the verified student. Students cannot
  // write progress directly; the database stamps completion times.
  const supabase = createAdminClient();
  // UPDATE only (never insert): the row is created when the student opens the paper,
  // so a paper can't be marked completed without having been opened first.
  const { error } = await supabase
    .from("paper_progress")
    .update({ status, completed_at: status === "completed" ? new Date().toISOString() : null })
    .eq("student_id", user.id)
    .eq("paper_id", paperId);
  if (error) throw new Error("Your change could not be saved. Please try again."); // never look done when it isn't
  // The page answers as soon as the record is saved. The accolade check runs straight after,
  // and its results (accolades, rarity, ranks, card) arrive as live updates.
  after(() => runAccoladeEngine({ wait: true }));
  revalidatePath("/", "layout");
}
