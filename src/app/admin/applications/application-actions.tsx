"use client";

import { useActionState } from "react";
import { useShowCredentials } from "@/components/credentials";
import { approveApplication, rejectApplication } from "./actions";
import type { ActionState } from "@/lib/types";
import { FormAlert, SubmitButton } from "@/components/form-bits";

export function ApplicationActions({ id, name, hasLogin }: { id: string; name: string; hasLogin: boolean }) {
  const showCredentials = useShowCredentials();
  const [approveState, approve] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await approveApplication(prev, formData);
    if (result?.credentials) showCredentials(result.credentials);
    return result;
  }, null);
  const [rejectState, reject] = useActionState(rejectApplication, null);
  const state = approveState ?? rejectState;

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="grid grid-cols-2 gap-2.5 [&_button]:w-full">
        <form action={reject}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton className="btn btn-danger btn-sm" pendingText="Rejecting…" confirmMessage={`Reject the registration from ${name}? They will not be able to access the portal. The record is kept.`}>
            Reject
          </SubmitButton>
        </form>
        <form action={approve}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton className="btn btn-success btn-sm" pendingText="Approving…" confirmMessage={
              hasLogin
                ? `Approve ${name}? They can then log in with the email and password they chose.`
                : `Approve ${name}? This earlier application has no password, so you will be shown a temporary one to send them.`
            }>
            Approve
          </SubmitButton>
        </form>
      </div>
      {state && (
        <div className="max-w-sm text-left">
          <FormAlert state={state} />
        </div>
      )}
    </div>
  );
}
