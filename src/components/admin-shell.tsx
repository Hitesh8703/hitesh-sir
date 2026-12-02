import type { ReactNode } from "react";
import { AppShell, type Section } from "@/components/app-shell";
import type { UserTheme } from "@/lib/theme";

/** The admin area. The first four sections are the phone's bottom bar; the rest sit under More. */
export function AdminShell({ name, theme, pending, children }: { name: string; theme: UserTheme; pending: number; children: ReactNode }) {
  const sections: Section[] = [
    { href: "/admin", label: "Overview", exact: true, icon: "M4 5h7v6H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 13h7v6H4z" },
    { href: "/admin/applications", label: "Applications", count: pending, icon: "M4 5h16v14H4zM4 6l8 7 8-7" },
    { href: "/admin/subjects", label: "Subjects & PDFs", icon: "M5 4.5h6a2 2 0 0 1 2 2V20a2.5 2.5 0 0 0-2.5-2H5zM21 4.5h-6a2 2 0 0 0-2 2V20a2.5 2.5 0 0 1 2.5-2H21z" },
    { href: "/admin/students", label: "Students", icon: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-3.6 3-5.5 6.5-5.5s6 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.9c2 .8 3.2 2.5 3.5 5.1" },
    { href: "/admin/announcements", label: "Announcements", icon: "M4 10v4h3l8 5V5l-8 5zM18.5 9a4 4 0 0 1 0 6" },
    { href: "/admin/accolades", label: "Accolades", icon: "M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.6 13.4 7 21l5-2.6L17 21l-1.6-7.6" },
    { href: "/admin/semesters", label: "Semesters", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
    { href: "/accolades", label: "Student collections", icon: "M5 3.5h14v17H5zM12 12.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM8 17c.6-2.2 2.1-3.3 4-3.3s3.4 1.1 4 3.3" },
  ];
  return (
    <AppShell name={name} theme={theme} home="/admin" badge="Administrator" sections={sections}>
      {children}
    </AppShell>
  );
}
