import { SubmitButton } from "@/components/form-bits";
import { formatBytes, formatDate } from "@/lib/format";
import type { Paper } from "@/lib/types";
import { deletePaper, setPaperKind } from "../actions";
import { RenamePaperForm, ReplaceFileButton } from "./paper-tools";

/** One PDF in the admin list: everyday actions first, deletion kept apart. */
export function AdminPaperCard({ paper: p, viewed, completed }: { paper: Paper; viewed: number; completed: number }) {
  const study = p.kind === "study_material";
  return (
    <li className="card min-w-0 p-5">
      <p className={`text-sm font-semibold ${study ? "text-emerald-700" : "text-gold-600"}`}>{study ? "Study material" : "Question paper"}</p>
      <h3 className="mt-1 text-lg leading-snug font-semibold wrap-anywhere">{p.title}</h3>
      <p className="mt-2 text-sm text-ink-600">
        {viewed} viewed, {completed} completed
      </p>
      <p className="text-xs text-ink-500 wrap-anywhere">
        {p.file_name} · {formatBytes(p.file_size)} · updated {formatDate(p.updated_at)}
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <a href={`/papers/${p.id}/open`} target="_blank" rel="noopener noreferrer" className="btn btn-primary min-h-11 px-4">
          Preview
        </a>
        <RenamePaperForm id={p.id} title={p.title} />
        <ReplaceFileButton paperId={p.id} subjectId={p.subject_id} />
        <form action={setPaperKind}>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="kind" value={study ? "question_paper" : "study_material"} />
          <SubmitButton className="btn btn-outline min-h-11 px-4" pendingText="Saving…">
            {study ? "Make it a question paper" : "Make it study material"}
          </SubmitButton>
        </form>
        <form action={deletePaper} className="sm:ml-auto">
          <input type="hidden" name="id" value={p.id} />
          <SubmitButton
            className="btn btn-danger min-h-11 px-4"
            pendingText="Deleting…"
            confirmMessage={`Delete “${p.title}”? The PDF and all student progress on it will be removed. This cannot be undone.`}
          >
            Delete
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}
