import Link from "next/link";
import { SubmitButton } from "@/components/form-bits";
import { EditSubjectForm } from "./subject-forms";
import { deleteSubject } from "./actions";

/** One subject in the admin list: what it holds, then its actions in one clear row. */
export function SubjectCard({ id, name, description, questionPapers, materials }: { id: string; name: string; description: string; questionPapers: number; materials: number }) {
  const total = questionPapers + materials;
  return (
    <li className="card flex min-w-0 flex-col gap-5 p-5">
      <div className="flex-1">
        <h2 className="font-display text-xl font-semibold wrap-anywhere">{name}</h2>
        {description && <p className="mt-1 text-sm text-ink-600 wrap-anywhere">{description}</p>}
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {[
            ["Question papers", questionPapers],
            ["Study materials", materials],
            ["Total PDFs", total],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse justify-end">
              <dt className="text-xs leading-tight text-ink-600">{k}</dt>
              <dd className="font-display text-2xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Link href={`/admin/subjects/${id}`} className="btn btn-primary col-span-2 min-h-12">
          Manage PDFs
        </Link>
        <EditSubjectForm id={id} name={name} description={description} />
        <form action={deleteSubject}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton
            className="btn btn-danger min-h-11 w-full"
            pendingText="Deleting…"
            confirmType={name}
            confirmMessage={`Delete “${name}” and all ${total} of its PDFs? Student progress on these papers will also be removed. This cannot be undone.`}
          >
            Delete
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}
