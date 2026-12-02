import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/form-bits";
import { formatDate } from "@/lib/format";
import type { Application, ApplicationStatus } from "@/lib/types";
import { ApplicationActions } from "./application-actions";
import { deleteApplication } from "./actions";

export const metadata: Metadata = { title: "Applications" };

const TABS: { key: ApplicationStatus; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

const BADGE: Record<ApplicationStatus, { label: string; style: string }> = {
  pending: { label: "Pending", style: "bg-amber-50 text-amber-800 ring-amber-200" },
  approved: { label: "Approved", style: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  rejected: { label: "Rejected", style: "bg-red-50 text-red-700 ring-red-200" },
};

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const { status: raw } = await searchParams;
  const status: ApplicationStatus = TABS.some((t) => t.key === raw) ? (raw as ApplicationStatus) : "pending";

  const supabase = await createClient();
  const { data } = await supabase
    .from("applications")
    .select("id, full_name, email, username, account_id, status, created_at, reviewed_at")
    .eq("status", status)
    .order("created_at", { ascending: status === "pending" });
  const applications = (data ?? []) as Application[];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Applications"
        description="Approved students log in with the email and password they signed up with. Rejected students cannot access the portal."
      />

      <div className="flex gap-1 rounded-xl border border-ink-200 bg-paper-dark p-1 sm:inline-flex">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/applications?status=${t.key}`}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-5 text-sm font-semibold ${
              status === t.key ? "bg-ink-200 text-gold-700" : "text-ink-600 hover:text-ink-900"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {applications.length === 0 ? (
        <EmptyState title={`No ${status} applications`}>
          {status === "pending" ? "New registrations from the Sign Up page will appear here." : null}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4">
          {applications.map((a) => (
            <li key={a.id} className="card flex min-w-0 flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-lg font-semibold wrap-anywhere">
                  {a.full_name}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${BADGE[a.status].style}`}>{BADGE[a.status].label}</span>
                </p>
                <p className="text-sm text-ink-600 wrap-anywhere">{a.email}</p>
                <p className="text-sm text-ink-600 wrap-anywhere">User ID: {a.username ?? "none (earlier application)"}</p>
                <p className="mt-1 text-xs text-ink-500">
                  Registered {formatDate(a.created_at)}
                  {a.reviewed_at && ` · Reviewed ${formatDate(a.reviewed_at)}`}
                </p>
              </div>
              {a.status === "pending" ? (
                <ApplicationActions id={a.id} name={a.full_name} hasLogin={!!a.account_id} />
              ) : (
                <form action={deleteApplication}>
                  <input type="hidden" name="id" value={a.id} />
                  <SubmitButton className="btn btn-ghost btn-sm" pendingText="Removing…" confirmMessage={
                      a.status === "rejected" && a.account_id
                        ? "Permanently remove this rejected registration and its unused login? The email and User ID can then be registered again."
                        : "Remove this record from the list? (This does not affect any student account.)"
                    }>
                    Remove record
                  </SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
