import "server-only";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { runAccoladeEngine } from "@/lib/accolades/engine";

export type OpenedPaper = { id: string; title: string; file_path: string; subject_id: string };

/**
 * Verifies the visitor and looks the paper up under Row Level Security (both at once; nothing
 * is used or recorded unless both succeed).
 */
export async function paperForVisitor(id: string) {
  const [current, paper] = await Promise.all([
    getCurrentUser(),
    createClient()
      .then((c) => c.from("papers").select("id, title, file_path, subject_id").eq("id", id).maybeSingle<OpenedPaper>())
      .then((r) => r.data),
  ]);
  if (!current || current.profile.status !== "active") return { redirect: "/login" } as const;
  if (current.profile.must_change_password) return { redirect: "/set-password" } as const;
  return { current, paper, student: !isAdmin(current.profile) } as const;
}

/**
 * Records "Viewed / In Progress" for a student (never downgrades "Completed", never marks
 * anything as completed). Written by trusted server code; the database stamps the time.
 */
export async function recordView(studentId: string, paperId: string) {
  const { data, error } = await createAdminClient()
    .from("paper_progress")
    .upsert({ student_id: studentId, paper_id: paperId, status: "in_progress" }, { onConflict: "student_id,paper_id", ignoreDuplicates: true })
    .select("paper_id");
  if (error) console.error("Could not record a view:", error.message);
  if (data?.length) after(() => runAccoladeEngine()); // a first view affects ranks and several accolades
}

/** A short-lived private link. With a name, the browser is told to save the file instead. */
export async function privateLink(paper: OpenedPaper, downloadAs?: string) {
  const supabase = await createClient();
  const { data } = await supabase.storage.from("papers").createSignedUrl(paper.file_path, 600, downloadAs ? { download: downloadAs } : undefined);
  return data?.signedUrl ?? null;
}

export const fileName = (title: string) => `${title.replace(/[^\w\- ]+/g, "").trim() || "paper"}.pdf`;
