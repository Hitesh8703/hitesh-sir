import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState, PageHeader } from "@/components/ui";
import { evaluateAccolades, PART4_ACCOLADES } from "@/lib/accolades/evaluate";
import { loadEngineData } from "@/lib/accolades/engine";
import { formatWhen } from "@/lib/accolades/types";

export const metadata: Metadata = { title: "Accolade audit" };
export const maxDuration = 60;

// Admin-only backfill audit: what each student has, what the 16 new accolades give them
// (already awarded, or waiting to be switched on) and which history could not be verified.
// The secret accolade is never included.

const FULL_LOG_FROM = "2026-11-28T15:58:00Z"; // undo / redo has been recorded since this moment
const PORTAL_START = "2026-11-16T00:00:00Z";

export default async function AccoladeAuditPage() {
  await requireAdmin();
  const db = createAdminClient();
  const { data: engine } = await db.from("accolade_engine").select("initialized_at").eq("id", 1).maybeSingle();
  if (!engine?.initialized_at) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Accolades" title="Backfill audit" />
        <EmptyState title="Accolades are not initialised yet" />
      </div>
    );
  }

  const { input, defs, rows } = await loadEngineData(db);
  const { byStudent } = evaluateAccolades(input);
  const { data: sources } = await db.from("paper_completion_events").select("student_id, source");
  const preLog = new Map<string, number>();
  for (const s of (sources ?? []) as { student_id: string; source: string }[]) if (s.source === "backfill") preLog.set(s.student_id, (preLog.get(s.student_id) ?? 0) + 1);

  const visible = defs.filter((d) => !d.secret);
  const defOf = new Map(visible.map((d) => [d.id, d]));
  const newIds = PART4_ACCOLADES.filter((id) => defOf.has(id));
  const switchedOn = newIds.filter((id) => defOf.get(id)!.is_enabled);

  const report = input.students
    .map((s) => {
      const ev = byStudent.get(s.id)!;
      const mine = rows.filter((r) => r.student_id === s.id && defOf.has(r.accolade_id));
      const ever = new Set(mine.map((r) => r.accolade_id));
      const isNew = (id: string) => (newIds as string[]).includes(id);
      const existing = mine.filter((r) => !isNew(r.accolade_id));
      const awardedNew = mine.filter((r) => isNew(r.accolade_id));
      const pending = newIds.filter((id) => !ever.has(id) && !defOf.get(id)!.is_enabled && ev.eligible.has(id));
      const projected = new Set([...ever, ...pending]);
      const notes: string[] = [];
      const pre = preLog.get(s.id) ?? 0;
      if (pre) notes.push(`${pre} completion${pre === 1 ? "" : "s"} recorded before the full log (28 Nov): exact times kept, but earlier undo / redo is unknown, so first-to-complete order for these uses time.`);
      if (!ev.eligible.has("comeback-reader")) notes.push("Comeback Reader can only use views since the portal opened (16 Nov).");
      return { s, ev, existing, awardedNew, pending, projected, notes };
    })
    .sort((a, b) => b.projected.size - a.projected.size || a.s.name.localeCompare(b.s.name));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Accolades"
        title="Backfill audit"
        description="Only you can see this page. It never shows the secret accolade or its conditions."
        actions={<Link href="/admin/accolades" className="btn btn-outline btn-sm">Back to accolades</Link>}
      />

      <section className="card space-y-2 p-5 text-sm text-ink-700">
        <p>
          <strong>{newIds.length} new accolades</strong>, {switchedOn.length} switched on.{" "}
          {switchedOn.length < newIds.length && "The rest are waiting for their artwork; their historical awards are applied the moment each is switched on."}
        </p>
        <p className="font-semibold">Reliable history used</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>First view of every PDF (server time) since {formatWhen(PORTAL_START).split(",")[0]}.</li>
          <li>Every completion, stamped by the server (never a phone&apos;s clock); undo / redo since {formatWhen(FULL_LOG_FROM)}.</li>
          <li>Real upload time of every PDF (for the 60-minute and 24-hour rules).</li>
        </ul>
        <p className="font-semibold">Could not be established</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Undo / redo before 28 Nov, and any view after the first one (only the first view is stored).</li>
          <li>Leaderboard positions before accolades started (The Comeback never awards past climbs).</li>
          <li>Progress on PDFs that were deleted (their rows are removed with the PDF).</li>
        </ul>
      </section>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-ink-100 text-xs text-ink-500 uppercase">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Existing accolades</th>
              <th className="px-4 py-3">New accolades awarded</th>
              <th className="px-4 py-3">Due when switched on</th>
              <th className="px-4 py-3 text-right">Distinct ever</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100 align-top">
            {report.map(({ s, existing, awardedNew, pending, projected, notes }) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">
                  {s.name}
                  {notes.map((n) => (
                    <p key={n} className="mt-1 max-w-56 text-xs font-normal text-ink-500">{n}</p>
                  ))}
                </td>
                <td className="px-4 py-3 text-ink-700">
                  {existing.length ? existing.map((r) => `${defOf.get(r.accolade_id)!.name}${r.is_active ? "" : " (not held now)"}`).join(", ") : "—"}
                </td>
                <td className="px-4 py-3 text-ink-700">
                  {awardedNew.length
                    ? awardedNew.map((r) => `${defOf.get(r.accolade_id)!.name}${r.retroactive ? " · historical" : ""}${defOf.get(r.accolade_id)!.kind === "dynamic" ? (r.is_active ? " · held" : " · not held now") : ""}`).join(", ")
                    : "—"}
                </td>
                <td className="px-4 py-3 text-ink-700">{pending.length ? pending.map((id) => defOf.get(id)!.name).join(", ") : "—"}</td>
                <td className="px-4 py-3 text-right font-display text-lg font-semibold">{projected.size}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
