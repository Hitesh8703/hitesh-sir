import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/form-bits";
import { closeTerm, makeTermCurrent, setSubjectArchived } from "./actions";
import { NewTermForm, StudentTermsForm, TermSubjectsForm } from "./forms";

export const metadata: Metadata = { title: "Semesters" };

type Term = { id: string; name: string; is_current: boolean; created_at: string; closed_at: string | null };

export default async function SemestersPage() {
  await requireAdmin();
  const db = createAdminClient();
  const [terms, termSubjects, subjects, students, log] = await Promise.all([
    db.from("academic_terms").select("id, name, is_current, created_at, closed_at").order("created_at"),
    db.from("term_subjects").select("term_id, subject_id"),
    db.from("subjects").select("id, name, archived_at").order("name"),
    db.from("profiles").select("id, full_name, term_id").eq("role", "student").eq("status", "active").order("full_name"),
    db.from("accolade_admin_audit").select("id, action, details, created_at").order("id", { ascending: false }).limit(15),
  ]);

  if (terms.error) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Accolades" title="Semesters" description="Subjects per semester, archived subjects and each student's semester." />
        <EmptyState title="Semesters not set up yet">
          Run <code>supabase/accolades-4.sql</code> in the Supabase SQL Editor, then reload this page.
        </EmptyState>
      </div>
    );
  }

  const termList = (terms.data ?? []) as Term[];
  const current = termList.find((t) => t.is_current) ?? null;
  const subjectList = (subjects.data ?? []) as { id: string; name: string; archived_at: string | null }[];
  const options = subjectList.map((s) => ({ id: s.id, name: s.name, archived: !!s.archived_at }));
  const studentList = (students.data ?? []) as { id: string; full_name: string; term_id: string | null }[];
  const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Accolades"
        title="Semesters"
        description={`"Every subject" accolades use the subjects of each student's own semester. Earned permanent accolades are never taken back when subjects change.`}
      />

      {!current && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          No semester is marked as current. New students join the current semester, so make one current.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <ul className="order-2 space-y-4 lg:order-1">
          {termList.map((t) => {
            const chosen = (termSubjects.data ?? []).filter((r) => r.term_id === t.id).map((r) => r.subject_id as string);
            const count = studentList.filter((s) => (s.term_id ?? current?.id) === t.id).length;
            return (
              <li key={t.id} className="card space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-lg font-semibold">{t.name}</p>
                      {t.is_current && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">Current</span>}
                      {t.closed_at && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-700">Closed {fmt(t.closed_at)}</span>}
                    </div>
                    <p className="text-xs text-ink-500">{count} student{count === 1 ? "" : "s"} · {chosen.length} subject{chosen.length === 1 ? "" : "s"}</p>
                  </div>
                  {!t.closed_at && (
                    <div className="flex flex-wrap gap-2">
                      {!t.is_current && (
                        <form action={makeTermCurrent}>
                          <input type="hidden" name="termId" value={t.id} />
                          <SubmitButton className="btn btn-success btn-sm" pendingText="Switching…" confirmMessage={`Make "${t.name}" the current semester? New students will join it.`}>
                            Make current
                          </SubmitButton>
                        </form>
                      )}
                      <form action={closeTerm}>
                        <input type="hidden" name="termId" value={t.id} />
                        <SubmitButton
                          className="btn btn-outline btn-sm"
                          pendingText="Closing…"
                          confirmMessage={`Close "${t.name}"? Its subject list is frozen for good (accolades already earned stay). This cannot be undone.`}
                        >
                          Close semester
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </div>
                <TermSubjectsForm termId={t.id} subjects={options} chosen={chosen} locked={!!t.closed_at} />
              </li>
            );
          })}
        </ul>
        <div className="order-1 lg:order-2">
          <NewTermForm terms={termList.map((t) => ({ id: t.id, name: t.name }))} currentId={current?.id ?? null} />
        </div>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Archive subjects</h2>
          <p className="text-sm text-ink-600">
            An archived subject stops being required in open semesters (closed semesters keep their frozen list). Its PDFs and history stay.
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {subjectList.map((s) => (
            <li key={s.id} className="card flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0 truncate text-sm font-medium">
                {s.name}
                {s.archived_at && <span className="ml-2 text-xs text-ink-500">archived {fmt(s.archived_at)}</span>}
              </span>
              <form action={setSubjectArchived}>
                <input type="hidden" name="subjectId" value={s.id} />
                <input type="hidden" name="archive" value={s.archived_at ? "false" : "true"} />
                <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…">
                  {s.archived_at ? "Unarchive" : "Archive"}
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Students&apos; semesters</h2>
          <p className="text-sm text-ink-600">Newly approved students join the current semester automatically.</p>
        </div>
        <div className="card p-5">
          <StudentTermsForm
            students={studentList.map((s) => ({ id: s.id, name: s.full_name || "Student", termId: s.term_id }))}
            terms={termList.filter((t) => !t.closed_at || studentList.some((s) => s.term_id === t.id)).map((t) => ({ id: t.id, name: t.name }))}
          />
        </div>
      </section>

      {(log.data ?? []).length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Change history</h2>
          <ul className="card divide-y divide-ink-100 text-sm">
            {(log.data ?? []).map((l) => (
              <li key={l.id as number} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                <span className="font-medium">{String(l.action).replaceAll("_", " ")}</span>
                <span className="min-w-0 flex-1 truncate text-ink-600">{summarise(l.details as Record<string, unknown>)}</span>
                <span className="text-xs text-ink-500">{new Date(l.created_at as string).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function summarise(d: Record<string, unknown>) {
  return Object.entries(d)
    .filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => `${k.replaceAll("_", " ")}: ${Array.isArray(v) ? `${v.length} item${v.length === 1 ? "" : "s"}` : typeof v === "object" ? "…" : String(v)}`)
    .join(" · ");
}
