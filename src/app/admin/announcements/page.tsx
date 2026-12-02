import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/form-bits";
import { deleteAnnouncement } from "./actions";
import { AnnouncementForm } from "./form";

export const metadata: Metadata = { title: "Announcements" };

type Row = { id: string; title: string; body: string; pinned: boolean; expires_at: string | null; created_at: string };
const IST = { timeZone: "Asia/Kolkata" } as const;

export default async function AnnouncementsPage() {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("announcements")
    .select("id, title, body, pinned, expires_at, created_at")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as Row[];
  const now = new Date().toISOString();

  return (
    <div className="space-y-8">
      <PageHeader title="Announcements" description="Shown on every student's Dashboard." />
      {error ? (
        <EmptyState title="Not set up yet">
          Run <code>supabase/announcements.sql</code> in the Supabase SQL Editor, then reload this page.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-start">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-display text-xl font-semibold">New announcement</h2>
            <AnnouncementForm />
          </section>
          <section className="min-w-0 space-y-4">
            {rows.length === 0 && <EmptyState title="No announcements yet" />}
            {rows.map((a) => (
              <article key={a.id} className="card space-y-3 p-5">
                <div>
                  <h3 className="text-lg font-semibold wrap-anywhere">{a.title}</h3>
                  <p className="text-xs text-ink-500">
                    {new Date(a.created_at).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short", year: "numeric" })}
                    {a.pinned && " · kept at the top"}
                    {a.expires_at && ` · ${a.expires_at > now ? "until" : "ended"} ${new Date(a.expires_at).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short" })}`}
                  </p>
                </div>
                {a.body && <p className="text-sm whitespace-pre-line text-ink-700 wrap-anywhere">{a.body}</p>}
                <details className="rounded-xl border border-ink-200 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">Edit</summary>
                  <div className="mt-3">
                    <AnnouncementForm
                      item={{ id: a.id, title: a.title, body: a.body, pinned: a.pinned, until: a.expires_at ? new Date(a.expires_at).toLocaleDateString("en-CA", IST) : "" }}
                    />
                  </div>
                </details>
                <form action={deleteAnnouncement}>
                  <input type="hidden" name="id" value={a.id} />
                  <SubmitButton className="btn btn-danger btn-sm" pendingText="Deleting…" confirmMessage={`Delete "${a.title}"? This cannot be undone.`}>
                    Delete
                  </SubmitButton>
                </form>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
