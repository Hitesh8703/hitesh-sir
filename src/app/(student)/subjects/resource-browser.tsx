"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Carousel } from "@/components/carousel";
import { SubmitButton } from "@/components/form-bits";
import { PROGRESS_LABEL, formatBytes } from "@/lib/format";
import { setPaperProgress } from "../actions";
import { PaperLink } from "../open-paper-button";
import type { StudentPaper } from "../data";

const KIND = { question_paper: "Question paper", study_material: "Study material" } as const;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const statusText = (p: StudentPaper) => (p.status === "in_progress" ? "Viewed" : PROGRESS_LABEL[p.status ?? "not_started"]);

/** The two resource carousels of a subject, and the action panel for the chosen resource. */
export function ResourceBrowser({ papers, classmates }: { papers: StudentPaper[]; classmates: number }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = useCallback((id: string) => setOpenId(id), []);
  const close = useCallback(() => setOpenId(null), []);
  // Looked up fresh, so the panel follows the server's data after every action.
  const chosen = papers.find((p) => p.id === openId) ?? null;
  return (
    <>
      <Shelf kind="question_paper" papers={papers} onOpen={open} />
      <Shelf kind="study_material" papers={papers} onOpen={open} />
      <ActionSheet paper={chosen} classmates={classmates} onClose={close} />
    </>
  );
}

const Shelf = memo(function Shelf({ kind, papers, onOpen }: { kind: StudentPaper["kind"]; papers: StudentPaper[]; onOpen: (id: string) => void }) {
  const list = papers.filter((p) => p.kind === kind);
  const done = list.filter((p) => p.status === "completed").length;
  const title = kind === "question_paper" ? "Question Papers" : "Study Materials";
  return (
    <section className="hs-section">
      <header>
        <h2>{title}</h2>
        <p>{list.length ? `${done} of ${list.length} completed` : "None yet"}</p>
      </header>
      {list.length === 0 ? (
        <p className="hs-empty">Hitesh Sir hasn&apos;t added any {title.toLowerCase()} to this subject yet.</p>
      ) : (
        <Carousel label={title} variant="resource" start={Math.max(0, list.findIndex((p) => p.status !== "completed"))}>
          {list.map((p) => (
            <button key={p.id} type="button" className="hs-res" data-kind={p.kind} onClick={() => onOpen(p.id)} aria-haspopup="dialog">
              <span className="hs-kind">{KIND[p.kind]}</span>
              <h3>{p.title}</h3>
              <span className="hs-res-meta">Added {date(p.created_at)} · {formatBytes(p.file_size)}</span>
              <span className="hs-status">
                <span className="hs-dot" data-s={p.status ?? "new"}>{statusText(p)}</span>
                <em>Actions</em>
              </span>
            </button>
          ))}
        </Carousel>
      )}
    </section>
  );
});

function ActionSheet({ paper, classmates, onClose }: { paper: StudentPaper | null; classmates: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = paper !== null;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Classmates = everyone except me.
  const othersViewed = paper ? Math.max(0, paper.viewed - (paper.status ? 1 : 0)) : 0;
  const othersDone = paper ? Math.max(0, paper.completed - (paper.status === "completed" ? 1 : 0)) : 0;
  return (
    <dialog ref={ref} className="hs-sheet" aria-labelledby="hs-sheet-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {paper && (
        <div className="hs-sheet-in hs-res-sheet" data-kind={paper.kind}>
          <button type="button" className="hs-x" aria-label="Close" onClick={onClose}>×</button>
          <p className="hs-kind" style={{ color: paper.kind === "study_material" ? "#6fc2b6" : "#d4b56e" }}>{KIND[paper.kind]}</p>
          <h2 id="hs-sheet-title">{paper.title}</h2>
          <dl className="hs-facts">
            <div><dt>Your status</dt><dd><span className="hs-dot" data-s={paper.status ?? "new"}>{statusText(paper)}</span></dd></div>
            <div><dt>Added</dt><dd>{date(paper.created_at)}</dd></div>
            <div><dt>File size</dt><dd>{formatBytes(paper.file_size)}</dd></div>
            <div><dt>Classmates</dt><dd>{othersViewed} of {classmates} viewed, {othersDone} completed</dd></div>
          </dl>
          <div className="hs-acts">
            <PaperLink paperId={paper.id} opened={paper.status !== null} className="hs-b hs-b-gold">Open PDF</PaperLink>
            <PaperLink paperId={paper.id} opened={paper.status !== null} download className="hs-b hs-b-line">Download</PaperLink>
            {paper.status === null ? (
              <p className="hs-wide text-center text-sm" style={{ color: "var(--soft)" }}>Open it first, then you can mark it as completed.</p>
            ) : (
              <form action={setPaperProgress}>
                <input type="hidden" name="paperId" value={paper.id} />
                <input type="hidden" name="status" value={paper.status === "completed" ? "in_progress" : "completed"} />
                {paper.status === "completed" ? (
                  <SubmitButton className="hs-b hs-b-line" pendingText="Saving…" confirmMessage={`Remove "${paper.title}" from your completed papers?`}>
                    Remove as completed
                  </SubmitButton>
                ) : (
                  <SubmitButton className="hs-b hs-b-teal" pendingText="Saving…">Mark as completed</SubmitButton>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
