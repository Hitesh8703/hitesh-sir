// Admin navigation tabs. (Students use StudentShell's five sections.)

export function adminLinks(pendingApplications: number) {
  return [
    { href: "/admin", label: "Overview" },
    { href: "/admin/applications", label: "Applications", count: pendingApplications },
    { href: "/admin/subjects", label: "Subjects & PDFs" },
    { href: "/admin/announcements", label: "Announcements" },
    { href: "/admin/students", label: "Students" },
    { href: "/admin/accolades", label: "Accolades" },
    { href: "/admin/semesters", label: "Semesters" },
  ];
}
