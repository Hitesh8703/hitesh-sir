"use client";

import { useActionState } from "react";
import { FormAlert, SubmitButton } from "@/components/form-bits";
import { awardHiddenGem, changeDeadline, createAccoladeTag, createMasteryAccolade, recalcRarityNow, recheckNow, replaceArtwork, runBackfill, setAccoladeClassification, updateCardThresholds } from "./actions";

export function EngineButtons({ initialized }: { initialized: boolean }) {
  const [backfillState, backfill] = useActionState(runBackfill, null);
  const [recheckState, recheck] = useActionState(recheckNow, null);
  return (
    <div className="space-y-3">
      {!initialized ? (
        <form action={backfill}>
          <SubmitButton className="btn btn-gold" pendingText="Checking everyone's history…">
            Initialise accolades (historical backfill)
          </SubmitButton>
        </form>
      ) : (
        <form action={recheck}>
          <SubmitButton className="btn btn-outline btn-sm" pendingText="Re-checking…">
            Re-check all accolades now
          </SubmitButton>
        </form>
      )}
      <FormAlert state={backfillState ?? recheckState} />
    </div>
  );
}

export function HiddenGemForm({ students }: { students: { id: string; name: string }[] }) {
  const [state, action] = useActionState(awardHiddenGem, null);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="gem-student" className="label">
          Student
        </label>
        <select id="gem-student" name="studentId" className="input" required defaultValue="">
          <option value="" disabled>
            Choose a student…
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="gem-reason" className="label">
          Personal reason <span className="font-normal text-ink-400">(optional, shown on the accolade)</span>
        </label>
        <textarea id="gem-reason" name="reason" maxLength={300} rows={2} className="input" placeholder="e.g. Helped everyone revise before the midsem" />
      </div>
      <FormAlert state={state} />
      <SubmitButton className="btn btn-primary" pendingText="Awarding…">
        Award The Hidden Gem
      </SubmitButton>
    </form>
  );
}

export function DeadlineForm({ accoladeId, expired, term }: { accoladeId: string; expired: boolean; term: string }) {
  const [state, action] = useActionState(changeDeadline, null);
  return (
    <form action={action} className="mt-3 space-y-2 rounded-xl border border-ink-200 bg-paper p-3">
      <input type="hidden" name="accoladeId" value={accoladeId} />
      <p className="text-xs font-semibold text-ink-700">{expired ? "Start a new term (the passed deadline stays closed)" : "Change this deadline"}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-ink-600">
          New deadline (India time)
          <input type="datetime-local" name="deadline" required className="input mt-1 h-9 py-1 text-sm" />
        </label>
        <label className="text-xs text-ink-600">
          Term {expired ? "(new name required)" : "(optional)"}
          <input name="term" required={expired} maxLength={80} placeholder={expired ? "e.g. Term 2 · 2027" : term} className="input mt-1 h-9 py-1 text-sm" />
        </label>
      </div>
      <label className="block text-xs text-ink-600">
        Reason (recorded)
        <input name="reason" required maxLength={300} placeholder="e.g. Exam rescheduled by the university" className="input mt-1 h-9 py-1 text-sm" />
      </label>
      <FormAlert state={state} />
      <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…" confirmMessage="Save this deadline change? It is recorded permanently in the audit log.">
        {expired ? "Start new term" : "Save new deadline"}
      </SubmitButton>
    </form>
  );
}

export function CardThresholdsForm({ values }: { values: Record<string, number> }) {
  const [state, action] = useActionState(updateCardThresholds, null);
  const rows = [
    ["silver", "Silver"],
    ["gold", "Gold"],
    ["diamond", "Diamond"],
    ["mythic", "Mythic"],
    ["obsidian", "Obsidian"],
    ["celestial", "Celestial"],
    ["ethereal", "Ethereal"],
    ["divine", "Divine"],
    ["transcendent", "Transcendent"],
    ["apex", "Apex"],
  ] as const;
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {rows.map(([id, label]) => (
          <label key={id} className="text-sm">
            <span className="label">{label}</span>
            <input id={`card-${id}`} name={id} type="number" min={1} max={200} defaultValue={values[id]} required className="input" />
          </label>
        ))}
      </div>
      <p className="text-xs text-ink-500">Distinct accolade types ever earned. Bronze is the starting card. Cards never move down a class.</p>
      <FormAlert state={state} />
      <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…" confirmMessage="Save new card thresholds? Cards that now qualify are upgraded immediately; no card is downgraded.">
        Save thresholds
      </SubmitButton>
    </form>
  );
}

export function MasteryAccoladeForm({
  subjects,
  terms,
  currentTermId,
}: {
  subjects: { id: string; name: string }[];
  terms: { id: string; name: string }[];
  currentTermId: string | null;
}) {
  const [state, action] = useActionState(createMasteryAccolade, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor="m-subject" className="label">Subject</label>
        <select id="m-subject" name="subjectId" required className="input" defaultValue="">
          <option value="" disabled>Choose a subject…</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="m-term" className="label">Semester</label>
        <select id="m-term" name="termId" required className="input" defaultValue={currentTermId ?? ""}>
          <option value="" disabled>Choose a semester…</option>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="m-name" className="label">Accolade name</label>
        <input id="m-name" name="name" required maxLength={60} className="input" placeholder="e.g. Finance Phenom" />
      </div>
      <div>
        <label htmlFor="m-deadline" className="label">
          Exam deadline, India time <span className="font-normal text-ink-400">(optional)</span>
        </label>
        <input id="m-deadline" name="deadline" type="datetime-local" className="input" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="m-desc" className="label">Short description</label>
        <input id="m-desc" name="description" required maxLength={200} className="input" placeholder="e.g. Mastered every Finance resource on the portal." />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="m-art" className="label">Artwork (square PNG or WebP, transparent background, under 900 KB)</label>
        <input id="m-art" name="artwork" type="file" accept="image/png,image/webp" required className="input" />
      </div>
      <div className="space-y-3 sm:col-span-2">
        <FormAlert state={state} />
        <SubmitButton className="btn btn-primary" pendingText="Creating…">Create mastery accolade</SubmitButton>
      </div>
    </form>
  );
}

export function ArtworkForm({ id, name }: { id: string; name: string }) {
  const [state, action] = useActionState(replaceArtwork, null);
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-ink-500 hover:text-ink-800">Replace artwork</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="id" value={id} />
        <input name="artwork" type="file" accept="image/png,image/webp" required className="input py-1 text-xs" aria-label={`New artwork for ${name}`} />
        <SubmitButton className="btn btn-outline btn-sm" pendingText="Uploading…">Upload</SubmitButton>
        <FormAlert state={state} />
      </form>
    </details>
  );
}

/** Primary type + classification tags of one accolade. Rarity is not editable (calculated). */
export function ClassificationForm({
  id,
  kind,
  primaryType,
  tags,
  allTags,
  lockedSecret,
}: {
  id: string;
  kind: "permanent" | "dynamic";
  primaryType: string;
  tags: string[];
  allTags: { id: string; label: string; description: string }[];
  lockedSecret: boolean;
}) {
  const [state, action] = useActionState(setAccoladeClassification, null);
  const real = kind === "dynamic" ? "Dynamic" : "Permanent";
  return (
    <details className="mt-2 rounded-xl border border-ink-200 p-2.5 text-xs">
      <summary className="cursor-pointer font-semibold text-ink-700">Edit type &amp; tags</summary>
      <form action={action} className="mt-2 space-y-2.5">
        <input type="hidden" name="id" value={id} />
        <fieldset>
          <legend className="font-semibold text-ink-600">Primary type</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {[kind, "just_for_fun"].map((t) => (
              <label key={t} className="inline-flex items-center gap-1.5">
                <input type="radio" name="primaryType" value={t} defaultChecked={primaryType === t} />
                {t === "just_for_fun" ? "Just for Fun" : real}
              </label>
            ))}
          </div>
          <p className="mt-1 text-ink-500">
            It is {kind === "dynamic" ? "lost when the criteria stop being met" : "kept forever once earned"}; changing that would change who holds it, so it isn&apos;t offered here.
          </p>
        </fieldset>
        <fieldset>
          <legend className="font-semibold text-ink-600">Tags</legend>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1.5">
            {allTags.map((t) => (
              <label key={t.id} className="inline-flex items-center gap-1.5" title={t.description}>
                <input
                  type="checkbox"
                  name="tags"
                  value={t.id}
                  defaultChecked={tags.includes(t.id)}
                  disabled={lockedSecret && t.id === "secret"}
                />
                {t.label}
                {lockedSecret && t.id === "secret" && <input type="hidden" name="tags" value="secret" />}
              </label>
            ))}
          </div>
        </fieldset>
        <FormAlert state={state} />
        <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…">
          Save type &amp; tags
        </SubmitButton>
      </form>
    </details>
  );
}

export function NewTagForm() {
  const [state, action] = useActionState(createAccoladeTag, null);
  return (
    <form action={action} className="grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-end">
      <div>
        <label htmlFor="tag-label" className="label">New tag name</label>
        <input id="tag-label" name="label" maxLength={40} required className="input" placeholder="e.g. Fest 2027" />
      </div>
      <div>
        <label htmlFor="tag-desc" className="label">What it means <span className="font-normal text-ink-400">(optional)</span></label>
        <input id="tag-desc" name="description" maxLength={300} className="input" placeholder="Shown when a student points at the tag" />
      </div>
      <SubmitButton className="btn btn-primary" pendingText="Adding…">Add tag</SubmitButton>
      <div className="sm:col-span-3"><FormAlert state={state} /></div>
    </form>
  );
}

export function RarityRecheckButton() {
  const [state, action] = useActionState(recalcRarityNow, null);
  return (
    <form action={action} className="space-y-2">
      <SubmitButton className="btn btn-outline btn-sm" pendingText="Re-checking…">Re-check rarity now</SubmitButton>
      <FormAlert state={state} />
    </form>
  );
}
