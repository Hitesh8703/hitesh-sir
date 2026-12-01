import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { SubmitButton } from "@/components/form-bits";
import { RARITY_STYLE, formatWhen, type Rarity } from "@/lib/accolades/types";
import { MASTERY_CATEGORY } from "@/lib/accolades/evaluate";
import { loadDeadlineData, type AccoladeDef } from "@/lib/accolades/engine";
import { revokeHiddenGem, setAccoladeEnabled, setSubjectLink } from "./actions";
import { ArtworkForm, CardThresholdsForm, DeadlineForm, EngineButtons, HiddenGemForm, MasteryAccoladeForm } from "./forms";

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
    db.from("accolades").select("*").order("sort_order"),
    db.from("student_accolades").select("student_id, accolade_id, is_active, note, last_earned_at"),
    db.from("profiles").select("id, full_name").eq("role", "student").eq("status", "active").order("full_name"),
    db.from("subjects").select("*").order("name"),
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
  const { rows: deadlineRows } = await loadDeadlineData(db);
  const [{ data: thresholdRows }, { data: cardRows }] = await Promise.all([
    db.from("card_classes").select("class, min_distinct").order("sort_order"),
    db.from("student_cards").select("student_id, card_class"),
  ]);
  const cardThresholds = thresholdRows?.length ? Object.fromEntries(thresholdRows.map((r) => [r.class as string, r.min_distinct as number])) : null;
  const classTally = new Map<string, number>();
  for (const r of (cardRows ?? []) as { student_id: string; card_class: string }[]) if (activeIds.has(r.student_id)) classTally.set(r.card_class, (classTally.get(r.card_class) ?? 0) + 1);
  const cardClassCounts = ["apex", "transcendent", "divine", "ethereal", "celestial", "obsidian", "mythic", "diamond", "gold", "silver", "bronze"].filter((k) => classTally.get(k)).map((k) => `${classTally.get(k)} ${k[0].toUpperCase()}${k.slice(1)}`).join(", ");
  const { data: auditRows } = await db
    .from("accolade_deadline_audit")
    .select("id, accolade_id, action, old_term, new_term, old_deadline, new_deadline, reason, created_at")
    .order("id", { ascending: false })
    .limit(50);
  const deadlineAudit = (auditRows ?? []) as {
    id: number; accolade_id: string; action: string; old_term: string | null; new_term: string;
    old_deadline: string | null; new_deadline: string; reason: string | null; created_at: string;
  }[];
  const { data: termRows, error: termErr } = await db.from("academic_terms").select("id, name, is_current, closed_at").order("created_at");
  const openTerms = ((termRows ?? []) as { id: string; name: string; is_current: boolean; closed_at: string | null }[]).filter((t) => !t.closed_at);
  const openSubjects = ((subjects ?? []) as { id: string; name: string; archived_at?: string | null }[]).filter((s) => !s.archived_at);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Administrator"
        title="Accolades"
        description={`${defs.filter((d) => !d.secret).length} accolades awarded automatically from students' real progress. Permanent ones are kept forever; dynamic ones come and go with current performance.`}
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

      <section className="card space-y-4 p-6">
        <div>
          <h2 className="font-display text-xl font-semibold">Identity card classes</h2>
          <p className="text-sm text-ink-600">
            Cards upgrade automatically from Bronze as students earn different accolade types.
            {cardClassCounts && ` Today: ${cardClassCounts}.`}
          </p>
        </div>
        {cardThresholds ? (
          <CardThresholdsForm values={cardThresholds} />
        ) : (
          <p className="text-sm text-ink-600">Run <code>supabase/cards.sql</code> in Supabase to switch identity cards on.</p>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Subject mastery deadlines</h2>
          <p className="text-sm text-ink-600">
            Each subject accolade can only be earned with completions recorded before its exam deadline (India time). The PDFs
            required are frozen at the deadline. Earned accolades are kept forever.
          </p>
        </div>
        {deadlineRows.length === 0 ? (
          <EmptyState title="Deadlines not set up">Run <code>supabase/accolades-3.sql</code> in Supabase to add this term&apos;s deadlines.</EmptyState>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {defs.filter((x) => x.category === MASTERY_CATEGORY).map(({ id }) => {
              const d = deadlineRows.find((r) => r.accolade_id === id);
              const def = defs.find((x) => x.id === id);
              const expired = !!d?.closed;
              return (
                <li key={id} className="card p-4 text-sm">
                  <div className="flex items-start gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local SVG artwork */}
                    <img src={def?.artwork ?? ""} alt="" width={44} height={44} className="size-11 rounded-full" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{def?.name}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${expired ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>
                          {d ? (expired ? "Closed" : "Open") : "No deadline"}
                        </span>
                      </div>
                      {d && (
                        <p className="mt-0.5 text-ink-600">
                          {d.term} · deadline <strong className="text-ink-900">{formatWhen(d.deadline)} IST</strong>
                        </p>
                      )}
                      <p className="text-xs text-ink-500">Earned by {everCount(id)} student{everCount(id) === 1 ? "" : "s"}</p>
                    </div>
                  </div>
                  <DeadlineForm accoladeId={id} expired={expired} term={d?.term ?? "Current term"} />
                </li>
              );
            })}
          </ul>
        )}
        {deadlineAudit.length > 0 && (
          <details className="card p-4 text-sm">
            <summary className="cursor-pointer font-semibold">Deadline change history ({deadlineAudit.length})</summary>
            <ul className="mt-3 space-y-2">
              {deadlineAudit.map((a) => (
                <li key={a.id} className="border-t border-ink-100 pt-2">
                  <span className="text-ink-500">{formatWhen(a.created_at)}</span> · <strong>{accName.get(a.accolade_id) ?? a.accolade_id}</strong> ·{" "}
                  {a.action === "created" ? "set" : a.action === "new_term" ? "new term" : "changed"}:{" "}
                  {a.old_deadline ? `${formatWhen(a.old_deadline)} (${a.old_term}) → ` : ""}
                  {formatWhen(a.new_deadline)} ({a.new_term})
                  {a.reason && <span className="text-ink-600"> — {a.reason}</span>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {!termErr && (
        <section className="card space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Add a subject-mastery accolade</h2>
              <p className="text-sm text-ink-600">
                For a new subject: students of that semester earn it by completing every PDF of the subject (before the deadline, if set).
                Its history is checked straight away. Semesters are managed on the{" "}
                <Link href="/admin/semesters" className="font-semibold underline">Semesters</Link> page.
              </p>
            </div>
          </div>
          <MasteryAccoladeForm
            subjects={openSubjects.map((s) => ({ id: s.id, name: s.name }))}
            terms={openTerms.map((t) => ({ id: t.id, name: t.name }))}
            currentTermId={openTerms.find((t) => t.is_current)?.id ?? null}
          />
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">All accolades</h2>
          <Link href="/admin/accolades/audit" className="btn btn-outline btn-sm">Backfill audit report</Link>
        </div>
        <ul className="grid gap-3 lg:grid-cols-2">
          {defs.map((d) => {
            const style = RARITY_STYLE[d.rarity as Rarity];
            const isSubject = d.category === MASTERY_CATEGORY;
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
                  {!d.is_enabled && !d.backfilled_at && (
                    <p className="mt-1 text-xs font-semibold text-amber-700">
                      New · waiting for its artwork. Switching it on also checks everyone&apos;s history for it.
                    </p>
                  )}
                  {!d.secret && <ArtworkForm id={d.id} name={d.name} />}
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
