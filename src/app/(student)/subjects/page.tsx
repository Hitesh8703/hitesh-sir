import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth";
import { loadStudentData } from "../data";
import { SubjectCarousel } from "./subject-carousel";

export const metadata: Metadata = { title: "Subjects" };

export default async function SubjectsPage() {
  const { user } = await requireStudent();
  const { subjects, summary } = await loadStudentData(user.id);

  return (
    <div className="hs-stage">
      <h1 className="hs-title">Subjects</h1>
      <p className="hs-sub">{summary.completed} of {summary.total} resources completed</p>
      {subjects.length === 0 ? <p className="hs-empty">No subjects yet. Check back soon.</p> : <SubjectCarousel subjects={subjects} />}
    </div>
  );
}
