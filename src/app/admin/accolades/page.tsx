import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { SubmitButton } from "@/components/form-bits";
import { RARITY_STYLE, formatWhen, type Rarity } from "@/lib/accolades/types";
import { SUBJECT_ACCOLADES } from "@/lib/accolades/evaluate";
import type { AccoladeDef } from "@/lib/accolades/engine";
import { revokeHiddenGem, setAccoladeEnabled, setSubjectLink } from "./actions";
import { EngineButtons, HiddenGemForm } from "./forms";

export const metadata: Metadata = { title: "Accolades" };
export const maxDuration = 60;

type EventRow = { id: number; student_id: string; accolade_id: string; event: string; via: string; reason: string | null; created_at: string };

export default async function AdminAccoladesPage() {
  await requireAdmin();
  const db = createAdminClient();
  const { data: engine, error: installErr } = await db.from("accolade_engine").select("initialized_at, last_run_at").eq("id", 1).maybeSingle();

  if (installErr || !engine) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Accolades" title="Accolades aren't installed yet" />
        <EmptyState title="Run the database step first">
          Run <code>supabase/accolades.sql</code> in Supabase → SQL Editor, then reload this page.
        </EmptyState>
      </div>
    );
  }

  const [{ data: defRows }, { data: holderRows }, { data: students }, { data: subjects }, { data: events }] = await Promise.all([
    db.from("accolades").select("id, name, category, description, criteria, kind, rarity, artwork, manual_only, is_enabled, subject_id, sort_order").order("sort_order"),
    db.from("student_accolades").select("student_id, accolade_id, is_active, note, last_earned_at"),
    db.from("profiles").select("id, full_name").eq("role", "student").eq("status", "active").order("full_name"),
    db.from("subjects").select("id, name").order("name"),
    db.from("accolade_events").select("id, student_id, accolade_id, event, via, reason, created_at").order("id", { ascending: false }).limit(150),
  ]);
  const defs = (defRows ?? []) as AccoladeDef[];
  const holders = (holderRows ?? []) as { student_id: string; accolade_id: string; is_active: boolean; note: string | null; last_earned_at: string }[];
  const activeIds = new Set((students ?? []).map((s) => s.id));
  const nameOf = new Map((students ?? []).map((s) => [s.id, s.full_name as string]));
  const accName = new Map(defs.map((d) => [d.id, d.name]));
  const heldCount = (id: string) => holders.filter((h) => h.accolade_id === id && h.is_active && activeIds.has(h.student_id)).length;
  const everCount = (id: string) => holders.filter((h) => h.accolade_id === id && activeIds.has(h.student_id)).length;
  const gemHolders = holders.filter((h) => h.accolade_id === "hidden-gem" && h.is_active && activeIds.has(h.student_id));
  const totalHeld = holders.filter((h) => h.is_active && activeIds.has(h.student_id)).length;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Administrator"
        title="Accolades"
        description="32 accolades awarded automatically from students' real progress. Permanent ones are kept forever; dynamic ones come and go with current performance."
        actions={<EngineButtons initialized={!!engine.initialized_at} />}
      />

      {!engine.initialized_at && (
        <p className="rounded-2xl border border-gold-300 bg-gold-200/30 p-4 text-sm">
          <strong>One last step:</strong> click <em>Initialise accolades</em>. It checks every student&apos;s existing history
          (papers viewed and completed, completion times, current ranks) and awards everything they have already earned.
          It never changes their progress and is safe to run more than once. Before that, check that each PDF is marked as a
          question paper or study material in <Link href="/admin/subjects" className="font-semibold underline">Subjects &amp; PDFs</Link>.
        </p>
      )}

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Accolades switched on" value={`${defs.filter((d) => d.is_enabled).length} / ${defs.length}`} accent />
        <StatCard label="Currently held (all students)" value={totalHeld} />
        <StatCard label="Initialised" value={engine.initialized_at ? "Yes" : "Not yet"} hint={engine.initialized_at ? formatWhen(engine.initialized_at) : undefined} />
        <StatCard label="Last automatic check" value={engine.last_run_at ? formatWhen(engine.last_run_at).split(",").slice(0, 2).join(",") : "—"} />
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="card space-y-4 p-6">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local SVG artwork */}
            <img src="/accolades/hidden-gem.svg" alt="" width={56} height={56} className="size-14" />
            <div>
              <h2 className="font-display text-xl font-semibold">The Hidden Gem</h2>
              <p className="text-sm text-ink-600">Only you can award or revoke this one.</p>
            </div>
          </div>
          <HiddenGemForm students={(students ?? []).map((s) => ({ id: s.id, name: s.full_name as string }))} />
        </div>
        <div className="card p-6">
          <h3 className="font-semibold">Current Hidden Gem holders</h3>
          {gemHolders.length === 0 ? (
            <p className="mt-2 text-sm text-ink-600">Nobody yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {gemHolders.map((h) => (
                <li key={h.student_id} className="flex items-start justify-between gap-3 rounded-xl border border-ink-200 p-3 text-sm">
                  <div>
                    <p className="font-semibold">{nameOf.get(h.student_id)}</p>
                    {h.note && <p className="text-ink-600 italic">“{h.note}”</p>}
                    <p className="text-xs text-ink-500">Since {formatWhen(h.last_earned_at)}</p>
                  </div>
                  <form action={revokeHiddenGem}>
                    <input type="hidden" name="studentId" value={h.student_id} />
                    <SubmitButton className="btn btn-danger btn-sm" pendingText="Revoking…" confirmMessage={`Revoke The Hidden Gem from ${nameOf.get(h.student_id)}?`}>
                      Revoke
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold">All accolades</h2>
        <ul className="grid gap-3 lg:grid-cols-2">
          {defs.map((d) => {
            const style = RARITY_STYLE[d.rarity as Rarity];
            const isSubject = (SUBJECT_ACCOLADES as readonly string[]).includes(d.id);
            return (
              <li key={d.id} className={`card flex gap-4 p-4 ${d.is_enabled ? "" : "opacity-60"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local SVG artwork */}
                <img src={d.artwork} alt={d.name} width={64} height={64} loading="lazy" className={`size-16 shrink-0 rounded-full ${d.is_enabled ? "" : "grayscale"}`} />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{d.name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${style.pill}`}>{style.label}</span>
                    <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-700">
                      {d.manual_only ? "Manual" : d.kind === "dynamic" ? "Dynamic" : "Permanent"}
                    </span>
                  </div>
                  <p className="mt-1 text-ink-600">{d.criteria}</p>
                  <p className="mt-1.5 text-xs text-ink-500">
                    Held now by <strong className="text-ink-800">{heldCount(d.id)}</strong> · ever earned by {everCount(d.id)}
                  </p>
                  {isSubject && (
                    <form action={setSubjectLink} className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={d.id} />
                      <label className="text-xs text-ink-500" htmlFor={`subj-${d.id}`}>
                        Subject:
                      </label>
                      <select id={`subj-${d.id}`} name="subjectId" defaultValue={d.subject_id ?? ""} className="input h-8 w-auto py-0 text-xs">
                        <option value="">Not linked</option>
                        {(subjects ?? []).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <SubmitButton className="btn btn-ghost btn-sm" pendingText="Saving…">
                        Save
                      </SubmitButton>
                    </form>
                  )}
                </div>
                <form action={setAccoladeEnabled} className="shrink-0">
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="enabled" value={d.is_enabled ? "false" : "true"} />
                  <SubmitButton
                    className={`btn btn-sm ${d.is_enabled ? "btn-outline" : "btn-success"}`}
                    pendingText="…"
                    confirmMessage={d.is_enabled ? `Switch off "${d.name}"? It disappears for students; its history is kept.` : undefined}
                  >
                    {d.is_enabled ? "Switch off" : "Switch on"}
                  </SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold">Award &amp; revocation history</h2>
        {(events ?? []).length === 0 ? (
          <EmptyState title="No history yet">Awards appear here once accolades are initialised.</EmptyState>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-ink-100 text-xs text-ink-500 uppercase">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Accolade</th>
                  <th className="px-4 py-3">Change</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {((events ?? []) as EventRow[]).map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-ink-600">{formatWhen(e.created_at)}</td>
                    <td className="px-4 py-2.5">{nameOf.get(e.student_id) ?? "Former student"}</td>
                    <td className="px-4 py-2.5 font-medium">{accName.get(e.accolade_id) ?? e.accolade_id}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.event === "awarded" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                        {e.event === "awarded" ? "Awarded" : "Lost"}
                      </span>
                      <span className="ml-1.5 text-xs text-ink-500">{e.via === "backfill" ? "historical" : e.via === "admin" ? "by you" : "auto"}</span>
                    </td>
                    <td className="px-4 py-2.5 text-ink-600">{e.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
