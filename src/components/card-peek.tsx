"use client";

import { useEffect, useRef, useState } from "react";
import { StudentCard, type StudentCardData } from "@/components/student-card";

/** "View Card": opens that student's full identity card over the page (view only). */
export function CardPeek({ data }: { data: StudentCardData }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-8 rounded-full px-3 py-1 text-xs font-semibold text-ink-800 ring-1 ring-ink-300 transition hover:bg-ink-900 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
        aria-label={`View ${data.name}'s identity card`}
      >
        View Card
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false); // click on the dark backdrop
        }}
        aria-label={`${data.name}'s identity card`}
        className="m-auto max-h-dvh max-w-[100vw] overflow-x-hidden overflow-y-auto border-0 bg-transparent p-0 backdrop:bg-ink-950/85 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div className="flex flex-col items-center gap-5 px-6 py-6">
            <div className="hsc-view">
              <StudentCard data={data} reveal idSuffix="peek" />
            </div>
            <button type="button" autoFocus onClick={() => setOpen(false)} className="btn border border-white/30 bg-white/10 text-white hover:bg-white/20">
              Close
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
