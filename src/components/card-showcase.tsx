"use client";

import { StudentCard, type StudentCardData } from "@/components/student-card";

/** A student's card on their profile (read-only: everything on it is earned, nothing is chosen). */
export function CardShowcase({ data }: { data: StudentCardData }) {
  return <StudentCard data={data} reveal />;
}
