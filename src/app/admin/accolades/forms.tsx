"use client";

import { useActionState } from "react";
import { FormAlert, SubmitButton } from "@/components/form-bits";
import { awardHiddenGem, recheckNow, runBackfill } from "./actions";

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
