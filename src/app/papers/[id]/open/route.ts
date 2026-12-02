import { NextResponse, after, type NextRequest } from "next/server";
import { recordEnigmaEvent } from "@/lib/accolades/enigma";
import { fileName, paperForVisitor, privateLink, recordView } from "@/lib/papers";

/**
 * Opens (or, with ?download=1, downloads) a paper.
 * 1. Checks the visitor is an approved, active student (or Hitesh).
 * 2. Records "Viewed / In Progress" for students (never downgrades "Completed").
 * 3. Download: a private link that tells the browser to save the file under its title.
 *    Open: a private link without that instruction, which the browser's own PDF viewer shows.
 *    Browsers with no PDF viewer (Android's, or ?reader=1 from the page) would save any PDF link
 *    instead of showing it, so they get the portal's in-tab reader.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const download = request.nextUrl.searchParams.get("download") === "1";
  const noViewer = request.nextUrl.searchParams.get("reader") === "1" || /Android/i.test(request.headers.get("user-agent") ?? "");
  const reader = !download && noViewer;

  const visit = await paperForVisitor(id);
  if ("redirect" in visit) return NextResponse.redirect(new URL(visit.redirect!, request.url));
  const { current, paper, student } = visit;
  if (!paper) return new NextResponse("Paper not found or you don't have access to it.", { status: 404 });

  // The view is always fully recorded before the PDF opens.
  const [url] = await Promise.all([
    reader ? `/papers/${paper.id}/read` : privateLink(paper, download ? fileName(paper.title) : undefined),
    student ? recordView(current.user.id, paper.id) : null,
  ]);
  if (student) {
    // A genuine click on Open / Download (never prefetched): may complete a secret path.
    const studentId = current.user.id;
    after(() => recordEnigmaEvent(studentId, { k: download ? "download" : "open", p: paper.id, s: paper.subject_id, t: Date.now() }));
  }
  if (!url) return new NextResponse("This PDF could not be opened right now. Please try again.", { status: 500 });
  return NextResponse.redirect(new URL(url, request.url), { status: 303, headers: { "Cache-Control": "no-store" } });
}
