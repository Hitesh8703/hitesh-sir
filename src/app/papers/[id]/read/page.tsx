import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { paperForVisitor, privateLink, recordView } from "@/lib/papers";
import { PdfReader } from "./reader";

export const metadata: Metadata = { title: "Read" };

/** The in-tab reader, used when the browser has no PDF viewer of its own (see ../open). */
export default async function ReadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const visit = await paperForVisitor(id);
  if ("redirect" in visit) redirect(visit.redirect!);
  if (!visit.paper) notFound();
  // Normally already recorded by the Open link; this keeps it exact for a bookmarked reader too.
  const [url] = await Promise.all([privateLink(visit.paper), visit.student ? recordView(visit.current.user.id, visit.paper.id) : null]);
  if (!url) throw new Error("This PDF could not be opened right now. Please try again.");
  return <PdfReader url={url} title={visit.paper.title} downloadHref={`/papers/${id}/open?download=1`} />;
}
