"use client";

import { reportOpened } from "@/components/accolades";

/** A small engraved mark at the foot of a page. */
export function SmallMark({ token }: { token: string }) {
  return (
    <div className="flex justify-center pt-8">
      <button
        type="button"
        aria-label="Engraved mark"
        onClick={() => reportOpened(token)}
        className="grid size-9 cursor-default place-items-center rounded-full text-ink-300 transition-colors active:text-gold-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
      >
        <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
          <path d="M12 2a6 6 0 0 0-3 11.2L7.5 22h9L15 13.2A6 6 0 0 0 12 2z" />
        </svg>
      </button>
    </div>
  );
}
