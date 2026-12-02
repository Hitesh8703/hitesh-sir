"use client";

import { useActionState } from "react";
import { FormAlert, SubmitButton } from "@/components/form-bits";
import { saveAnnouncement } from "./actions";

export function AnnouncementForm({ item }: { item?: { id: string; title: string; body: string; pinned: boolean; until: string } }) {
  const [state, action] = useActionState(saveAnnouncement, null);
  return (
    <form action={action} className="space-y-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <label className="label">
        Title
        <input name="title" required maxLength={120} defaultValue={item?.title} className="input mt-1.5" />
      </label>
      <label className="label">
        Message
        <textarea name="body" rows={4} maxLength={2000} defaultValue={item?.body} className="input mt-1.5" />
      </label>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="label mb-0">
          Show until (optional)
          <input type="date" name="until" defaultValue={item?.until} className="input mt-1.5" />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="pinned" defaultChecked={item?.pinned} className="size-5 accent-gold-500" />
          Keep at the top
        </label>
      </div>
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">{item ? "Save changes" : "Publish announcement"}</SubmitButton>
    </form>
  );
}
