import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { NewSubjectForm } from "./subject-forms";
import { SubjectCard } from "./subject-card";

export const metadata: Metadata = { title: "Subjects & PDFs" };

type Row = { id: string; name: string; description: string; papers: { kind: string }[] };

export default async function AdminSubjectsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("subjects").select("id, name, description, papers(kind)").order("name");
  const subjects = (data ?? []) as Row[];

  return (
    <div className="space-y-7">
      <PageHeader title="Subjects & PDFs" description="Open a subject to upload, replace or delete its PDFs." />
      <NewSubjectForm startOpen={subjects.length === 0} />
      {subjects.length === 0 ? (
        <EmptyState title="No subjects yet">Add your first subject using the form.</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {subjects.map((s) => (
            <SubjectCard
              key={s.id}
              id={s.id}
              name={s.name}
              description={s.description}
              questionPapers={s.papers.filter((p) => p.kind === "question_paper").length}
              materials={s.papers.filter((p) => p.kind === "study_material").length}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
