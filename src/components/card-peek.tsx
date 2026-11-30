"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CardChip, StudentCard, type StudentCardData } from "@/components/student-card";

/** The leaderboard's class chip as a button: opens that student's identity card. */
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
        className="rounded-sm transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
        aria-label={`View ${data.name}'s identity card`}
        title={`View ${data.name}'s card`}
      >
        <CardChip cls={data.cls} />
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false); // click on the dark backdrop
        }}
        aria-label={`${data.name}'s identity card`}
        className="m-auto overflow-visible border-0 bg-transparent p-0 backdrop:bg-ink-950/75 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div className="flex flex-col items-center gap-4 p-4">
            <StudentCard data={data} reveal idSuffix="peek" />
            <div className="flex gap-2">
              <Link
                href={`/accolades?student=${data.studentId}`}
                className="btn btn-sm border border-white/25 bg-white/10 text-white hover:bg-white/20"
                onClick={() => setOpen(false)}
              >
                All accolades
              </Link>
              <button type="button" autoFocus onClick={() => setOpen(false)} className="btn btn-sm border border-white/25 bg-white/10 text-white hover:bg-white/20">
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
