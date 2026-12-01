// Navigation tabs shared by every page that shows the app header.

export const STUDENT_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/subjects", label: "Subjects" },
  { href: "/accolades", label: "Accolades" },
];

export function adminLinks(pendingApplications: number) {
  return [
    { href: "/admin", label: "Overview" },
    { href: "/admin/applications", label: "Applications", count: pendingApplications },
    { href: "/admin/subjects", label: "Subjects & PDFs" },
    { href: "/admin/students", label: "Students" },
    { href: "/admin/accolades", label: "Accolades" },
    { href: "/admin/semesters", label: "Semesters" },
  ];
}
