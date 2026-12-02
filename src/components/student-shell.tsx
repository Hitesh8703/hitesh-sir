"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { signOut } from "@/app/login/actions";

/* The student area: a collapsible sidebar on desktop, a bottom bar on phones. */

const SECTIONS = [
  { href: "/dashboard", label: "Dashboard", icon: "M4 5h7v6H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 13h7v6H4z" },
  { href: "/subjects", label: "Subjects", icon: "M5 4.5h6a2 2 0 0 1 2 2V20a2.5 2.5 0 0 0-2.5-2H5zM21 4.5h-6a2 2 0 0 0-2 2V20a2.5 2.5 0 0 1 2.5-2H21z" },
  { href: "/profile", label: "Player Profile", icon: "M5 3.5h14v17H5zM12 12.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM8 17c.6-2.2 2.1-3.3 4-3.3s3.4 1.1 4 3.3" },
  { href: "/accolades", label: "Achievements", icon: "M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.6 13.4 7 21l5-2.6L17 21l-1.6-7.6" },
  { href: "/rankings", label: "Rankings", icon: "M4 20v-7h5v7M9.5 20V5h5v15M15 20v-10h5v10M3 20h18" },
];

const KEY = "hs-sidebar";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const isCollapsed = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function StudentShell({ name, children }: { name: string; children: ReactNode }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);
  const toggle = () => {
    try {
      localStorage.setItem(KEY, collapsed ? "0" : "1");
    } catch {}
    listeners.forEach((f) => f());
  };
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-dvh">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-ink-200 bg-paper-dark/80 px-3 py-5 lg:flex ${collapsed ? "w-[76px]" : "w-60"}`}>
        <div className={`flex h-10 items-center overflow-hidden ${collapsed ? "w-9 self-center" : "px-2"}`}>
          <Logo href="/dashboard" />
        </div>
        <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
          {SECTIONS.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              aria-current={active(s.href) ? "page" : undefined}
              title={collapsed ? s.label : undefined}
              className={`relative flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium transition ${
                active(s.href) ? "bg-ink-200 text-gold-700 before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-full before:bg-gold-500" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900"
              }`}
            >
              <Icon d={s.icon} />
              <span className={collapsed ? "sr-only" : "whitespace-nowrap"}>{s.label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          {!collapsed && <p className="truncate px-3 text-sm font-medium text-ink-700">{name}</p>}
          <form action={signOut}>
            <button type="submit" title="Sign out" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900">
              <Icon d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
              <span className={collapsed ? "sr-only" : ""}>Sign out</span>
            </button>
          </form>
          <button type="button" onClick={toggle} aria-expanded={!collapsed} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900">
            <Icon d={collapsed ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
            <span className={collapsed ? "sr-only" : ""}>{collapsed ? "Expand menu" : "Collapse menu"}</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-4 pt-3 lg:hidden">
          <Logo href="/dashboard" />
          <form action={signOut}>
            <button type="submit" className="min-h-11 rounded-lg px-3 text-sm font-medium text-ink-600 hover:text-ink-900">
              Sign out
            </button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-14">{children}</main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-[#0d1726] pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={active(s.href) ? "page" : undefined}
                className={`relative flex h-[66px] flex-col items-center justify-start gap-1 px-0.5 pt-2.5 text-center text-[11px] leading-[1.1] font-medium ${
                  active(s.href) ? "text-gold-700 before:absolute before:top-0 before:h-[3px] before:w-9 before:rounded-b-full before:bg-gold-500" : "text-ink-600"
                }`}
              >
                <Icon d={s.icon} />
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
