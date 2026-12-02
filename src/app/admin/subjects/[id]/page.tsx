import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import type { Paper, PaperStat, Subject } from "@/lib/types";
import { PaperUploader } from "./paper-tools";
import { AdminPaperCard } from "./paper-card";

export const metadata: Metadata = { title: "Manage PDFs" };

export default async function AdminSubjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const { data: subject } = await supabase
    .from("subjects")
    .select("id, name, description, created_at")
    .eq("id", id)
    .maybeSingle<Subject>();
  if (!subject) notFound();

  const [{ data: paperRows }, { data: statRows }] = await Promise.all([
    supabase
      .from("papers")
      .select("id, subject_id, title, file_path, file_name, file_size, kind, created_at, updated_at")
      .eq("subject_id", id)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_paper_stats"),
  ]);
  const papers = (paperRows ?? []) as Paper[];
  const stats = new Map(((statRows ?? []) as PaperStat[]).map((s) => [s.paper_id, s]));

  return (
    <div className="space-y-8">
      <Link href="/admin/subjects" className="inline-flex min-h-11 items-center text-sm font-medium text-ink-600 hover:text-ink-900">
        ← All subjects
      </Link>
      <PageHeader title={subject.name} description={subject.description || undefined} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="order-2 lg:order-1">
          {papers.length === 0 ? (
            <EmptyState title="No PDFs in this subject yet">Upload the first paper using the form.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {papers.map((p) => (
                <AdminPaperCard key={p.id} paper={p} viewed={stats.get(p.id)?.viewed_count ?? 0} completed={stats.get(p.id)?.completed_count ?? 0} />
              ))}
            </ul>
          )}
        </div>
        <div className="order-1 lg:order-2">
          <PaperUploader subjectId={subject.id} />
        </div>
      </div>
    </div>
  );
}
