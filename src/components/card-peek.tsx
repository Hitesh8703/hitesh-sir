"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { StudentCardData } from "@/components/student-card";

// The card itself loads when first asked for; its space is reserved, so nothing jumps.
const load = () => import("@/components/student-card").then((m) => m.StudentCard);
const Space = () => <div className="aspect-[300/470] w-[300px] max-w-full rounded-2xl border border-ink-300 bg-ink-100" role="status" aria-label="Loading card" />;
const StudentCard = dynamic(load, { ssr: false, loading: Space });

/** "View Card": opens that student's full identity card over the page (view only). */
export function CardPeek({ data, label = "View Card", className }: { data: StudentCardData; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onPointerDown={load}
        onPointerEnter={load}
        onClick={() => setOpen(true)}
        className={className ?? "min-h-9 rounded-full px-3 py-1 text-xs font-semibold text-ink-800 ring-1 ring-ink-300 hover:bg-ink-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 active:bg-ink-300"}
        aria-label={`View ${data.name}'s identity card`}
      >
        {label}
      </button>
      {open && <CardDialog data={data} onClose={() => setOpen(false)} />}
    </>
  );
}

function CardDialog({ data, onClose }: { data: StudentCardData; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draw, setDraw] = useState(false);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    // Open first, draw the card just after: the tap is answered immediately.
    let second = 0;
    const first = requestAnimationFrame(() => (second = requestAnimationFrame(() => setDraw(true))));
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose(); // click on the dark backdrop
      }}
      aria-label={`${data.name}'s identity card`}
      className="m-auto max-h-dvh max-w-[100vw] overflow-x-hidden overflow-y-auto border-0 bg-transparent p-0 backdrop:bg-[#03060c]/90"
    >
      <div className="flex flex-col items-center gap-5 px-6 py-6">
        <div className="hsc-view">{draw ? <StudentCard data={data} reveal idSuffix="peek" /> : <Space />}</div>
        <button type="button" autoFocus onClick={onClose} className="btn border border-ink-300 bg-ink-100 text-ink-900 hover:bg-ink-200">
          Close
        </button>
      </div>
    </dialog>
  );
}
