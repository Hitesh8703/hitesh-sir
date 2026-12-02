import type { ReactNode } from "react";
import { AppShell, type Section } from "@/components/app-shell";
import type { UserTheme } from "@/lib/theme";

const SECTIONS: Section[] = [
  { href: "/dashboard", label: "Dashboard", icon: "M4 5h7v6H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 13h7v6H4z" },
  { href: "/subjects", label: "Subjects", icon: "M5 4.5h6a2 2 0 0 1 2 2V20a2.5 2.5 0 0 0-2.5-2H5zM21 4.5h-6a2 2 0 0 0-2 2V20a2.5 2.5 0 0 1 2.5-2H21z" },
  { href: "/profile", label: "Player Profile", icon: "M5 3.5h14v17H5zM12 12.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM8 17c.6-2.2 2.1-3.3 4-3.3s3.4 1.1 4 3.3" },
  { href: "/accolades", label: "Achievements", icon: "M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.6 13.4 7 21l5-2.6L17 21l-1.6-7.6" },
  { href: "/rankings", label: "Rankings", icon: "M4 20v-7h5v7M9.5 20V5h5v15M15 20v-10h5v10M3 20h18" },
];

/** The student area. */
export function StudentShell({ name, theme, children }: { name: string; theme: UserTheme; children: ReactNode }) {
  return (
    <AppShell name={name} theme={theme} home="/dashboard" sections={SECTIONS}>
      {children}
    </AppShell>
  );
}
