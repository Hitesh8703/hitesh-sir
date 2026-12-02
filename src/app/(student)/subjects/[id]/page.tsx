import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../subjects.css";
import { requireStudent } from "@/lib/auth";
import { percent } from "@/lib/format";
import { loadStudentData } from "../../data";
import { ResourceBrowser } from "../resource-browser";

export const metadata: Metadata = { title: "Subject" };

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireStudent();
  const { id } = await params;
  const { subjects, summary } = await loadStudentData(user.id);
  const subject = subjects.find((s) => s.id === id);
  if (!subject) notFound();

  const classmates = Math.max(0, summary.students - 1);
  const total = subject.papers.length;
  const qp = subject.papers.filter((p) => p.kind === "question_paper").length;
  const done = subject.papers.filter((p) => p.status === "completed").length;
  const rate = percent(done, total);

  return (
    <div className="hs-stage">
      <Link href="/subjects" className="hs-back">
        <span aria-hidden="true">←</span> All subjects
      </Link>
      <h1 className="hs-title">{subject.name}</h1>
      {subject.description && <p className="hs-sub">{subject.description}</p>}

      <div className="hs-hero" style={{ marginTop: "1.1rem" }}>
        <dl className="hs-counts">
          <div><dt>Question papers</dt><dd>{qp}</dd></div>
          <div><dt>Study materials</dt><dd>{total - qp}</dd></div>
          <div><dt>Total resources</dt><dd>{total}</dd></div>
        </dl>
        <div>
          <p className="hs-row">
            <b>{done} completed</b>
            <span>{total - done} remaining · {rate}%</span>
          </p>
          <div className="hs-bar" role="progressbar" aria-label="Completion" aria-valuenow={rate} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${rate}%` }} />
          </div>
        </div>
      </div>

      <ResourceBrowser papers={subject.papers} classmates={classmates} />
    </div>
  );
}
