import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { runAccoladeEngineLater } from "@/lib/accolades/engine";
import { recordEnigmaEvent } from "@/lib/accolades/enigma";
import { after } from "next/server";

/**
 * Opens (or, with ?download=1, downloads) a paper.
 * 1. Checks the visitor is an approved, active student (or Hitesh).
 * 2. Records "Viewed / In Progress" for students (never downgrades "Completed").
 * 3. Redirects to a private signed link that expires after 10 minutes.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const download = request.nextUrl.searchParams.get("download") === "1";

  // The paper is looked up (under Row Level Security) while the visitor is being verified;
  // nothing is used or recorded unless the checks below pass.
  const [current, { data: paper }] = await Promise.all([
    getCurrentUser(),
    createClient().then((c) => c.from("papers").select("id, title, file_path, subject_id").eq("id", id).maybeSingle()),
  ]);
  if (!current || current.profile.status !== "active") {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (current.profile.must_change_password) {
    return NextResponse.redirect(new URL("/set-password", request.url));
  }

  const supabase = await createClient();
  // Row Level Security only returns the paper if this person may see it.
  if (!paper) {
    return new NextResponse("Paper not found or you don't have access to it.", { status: 404 });
  }

  const student = !isAdmin(current.profile);
  const record = async () => {
    if (!student) return;
    // Written by trusted server code for the verified student only (students cannot
    // write progress directly). The database stamps the time.
    const recorded = await createAdminClient().from("paper_progress").upsert(
      { student_id: current.user.id, paper_id: paper.id, status: "in_progress" },
      { onConflict: "student_id,paper_id", ignoreDuplicates: true },
    );
    if (recorded.error) console.error("Could not record a view:", recorded.error.message);
    runAccoladeEngineLater(); // views affect ranks and several accolades
    // A genuine click on Open / Download (never prefetched): may complete a secret path.
    const studentId = current.user.id;
    after(() => recordEnigmaEvent(studentId, { k: download ? "download" : "open", p: paper.id, s: paper.subject_id as string, t: Date.now() }));
  };

  const safeName = `${paper.title.replace(/[^\w\- ]+/g, "").trim() || "paper"}.pdf`;
  // The view is always fully recorded before the PDF opens.
  const [, { data: signed, error }] = await Promise.all([
    record(),
    supabase.storage.from("papers").createSignedUrl(paper.file_path, 600, download ? { download: safeName } : undefined),
  ]);

  if (error || !signed) {
    return new NextResponse("This PDF could not be opened right now. Please try again.", { status: 500 });
  }
  return NextResponse.redirect(signed.signedUrl, 303);
}
