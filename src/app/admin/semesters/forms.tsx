"use client";

import { useActionState } from "react";
import { FormAlert, SubmitButton } from "@/components/form-bits";
import { createTerm, saveStudentTerms, saveTermCohort, saveTermDetails, saveTermSubjects } from "./actions";

type Option = { id: string; name: string };

export function NewTermForm({ terms, currentId }: { terms: Option[]; currentId: string | null }) {
  const [state, action] = useActionState(createTerm, null);
  return (
    <form action={action} className="card space-y-4 p-5">
      <p className="font-display text-lg font-semibold">Add a semester</p>
      <div>
        <label htmlFor="term-name" className="label">Name</label>
        <input id="term-name" name="name" required maxLength={80} className="input" placeholder="e.g. Semester 4" />
      </div>
      <div>
        <label htmlFor="term-copy" className="label">Start with the subjects of</label>
        <select id="term-copy" name="copyFrom" className="input" defaultValue={currentId ?? ""}>
          <option value="">No subjects (choose them after)</option>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>
      <FormAlert state={state} />
      <SubmitButton className="btn btn-primary w-full" pendingText="Adding…">Add semester</SubmitButton>
    </form>
  );
}

export function TermSubjectsForm({
  termId,
  subjects,
  chosen,
  locked,
}: {
  termId: string;
  subjects: (Option & { archived: boolean })[];
  chosen: string[];
  locked: boolean;
}) {
  const [state, action] = useActionState(saveTermSubjects, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="termId" value={termId} />
      <fieldset disabled={locked} className="flex flex-wrap gap-2">
        <legend className="sr-only">Subjects in this semester</legend>
        {subjects.map((s) => (
          <label
            key={s.id}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-ink-200 min-h-11 px-3 py-1.5 text-sm has-checked:border-gold-400 has-checked:bg-gold-100/60"
          >
            <input type="checkbox" name="subject" value={s.id} defaultChecked={chosen.includes(s.id)} className="accent-gold-600" />
            {s.name}
            {s.archived && <span className="text-xs text-ink-500">(archived)</span>}
          </label>
        ))}
      </fieldset>
      {!locked && (
        <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…">Save subjects</SubmitButton>
      )}
      <FormAlert state={state} />
    </form>
  );
}

export function StudentTermsForm({
  students,
  terms,
}: {
  students: { id: string; name: string; termId: string | null }[];
  terms: Option[];
}) {
  const [state, action] = useActionState(saveStudentTerms, null);
  return (
    <form action={action} className="space-y-4">
      <ul className="grid gap-2 sm:grid-cols-2">
        {students.map((s) => (
          <li key={s.id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-ink-200 px-3 py-3">
            <span className="min-w-0 text-sm font-medium wrap-anywhere">{s.name}</span>
            <select name={`term_${s.id}`} defaultValue={s.termId ?? ""} className="input w-full py-2 text-sm sm:w-44" aria-label={`Semester for ${s.name}`}>
              <option value="">Current semester</option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <FormAlert state={state} />
      <SubmitButton className="btn btn-primary btn-sm" pendingText="Saving…">Save semesters</SubmitButton>
    </form>
  );
}

export function TermDetailsForm({ id, name, description, startsOn, endsOn, finished, begun }: { id: string; name: string; description: string; startsOn: string; endsOn: string; finished: boolean; begun: boolean }) {
  const [state, action] = useActionState(saveTermDetails, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="termId" value={id} />
      <label className="label">
        Name
        <input name="name" required maxLength={80} defaultValue={name} className="input mt-1" />
      </label>
      <label className="label">
        Description (optional)
        <input name="description" maxLength={300} defaultValue={description} className="input mt-1" />
      </label>
      {!finished && (
        <>
          <label className="label">
            Start date (India time)
            <input type="date" name="startsOn" defaultValue={startsOn} className="input mt-1" />
            <span className="mt-1 block text-xs font-normal text-ink-500">{begun ? "Already begun." : "Begins by itself at 12:00 AM on this day."}</span>
          </label>
          <label className="label">
            End date (optional)
            <input type="date" name="endsOn" defaultValue={endsOn} className="input mt-1" />
            <span className="mt-1 block text-xs font-normal text-ink-500">Last day that counts. Empty: runs until the next one begins.</span>
          </label>
        </>
      )}
      <div className="space-y-2 sm:col-span-2">
        <FormAlert state={state} />
        <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…">Save details</SubmitButton>
      </div>
    </form>
  );
}

export function TermCohortForm({ termId, students, chosen }: { termId: string; students: Option[]; chosen: string[] }) {
  const [state, action] = useActionState(saveTermCohort, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="termId" value={termId} />
      <p className="text-sm text-ink-600">Tick who takes part. If nobody is ticked, everyone in the outgoing semester continues automatically.</p>
      <div className="flex flex-wrap gap-2">
        {students.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-ink-200 min-h-11 px-3 py-1.5 text-sm has-checked:border-gold-400 has-checked:bg-gold-100/60">
            <input type="checkbox" name="student" value={s.id} defaultChecked={chosen.includes(s.id)} className="accent-gold-600" />
            {s.name}
          </label>
        ))}
      </div>
      <FormAlert state={state} />
      <SubmitButton className="btn btn-outline btn-sm" pendingText="Saving…">Save students</SubmitButton>
    </form>
  );
}
