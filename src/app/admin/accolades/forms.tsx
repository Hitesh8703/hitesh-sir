"use client";

import { useActionState } from "react";
import { FormAlert, SubmitButton } from "@/components/form-bits";
import { awardHiddenGem, changeDeadline, recheckNow, runBackfill, updateCardThresholds } from "./actions";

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
  ] as const;
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {rows.map(([id, label]) => (
          <label key={id} className="text-sm">
            <span className="label">{label}</span>
            <input id={`card-${id}`} name={id} type="number" min={1} max={100} defaultValue={values[id]} required className="input" />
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
