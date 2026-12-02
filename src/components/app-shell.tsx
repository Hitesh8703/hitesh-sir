"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ThemeSync, ThemeToggle, leaveTheme } from "@/components/theme-toggle";
import { signOut } from "@/app/login/actions";
import type { UserTheme } from "@/lib/theme";

/* The frame around every signed-in page: a collapsible sidebar on desktop, a bottom bar on
   phones. With more than five sections, phones show the first four and a "More" panel. */

export type Section = { href: string; label: string; icon: string; count?: number; exact?: boolean };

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

/** Lights up the tapped section straight away, while its page is still arriving. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`absolute inset-1 -z-10 rounded-xl bg-gold-600/25 transition-opacity duration-150 ${pending ? "opacity-100" : "opacity-0"}`} />;
}

function Count({ n, className = "" }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={`rounded-full bg-gold-500 px-1.5 py-0.5 text-[11px] leading-none font-bold text-[#14120a] ${className}`}>
      {n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

export function AppShell({ name, theme, home, badge, sections, children }: { name: string; theme: UserTheme; home: string; badge?: string; sections: Section[]; children: ReactNode }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);
  const toggle = () => {
    try {
      localStorage.setItem(KEY, collapsed ? "0" : "1");
    } catch {}
    listeners.forEach((f) => f());
  };
  const active = (s: Section) => pathname === s.href || (!s.exact && pathname.startsWith(`${s.href}/`));
  const overflow = sections.length > 5;
  const bar = overflow ? sections.slice(0, 4) : sections;
  const rest = overflow ? sections.slice(4) : [];
  const tab = (on: boolean) =>
    `relative isolate flex h-[66px] w-full active:bg-ink-200/60 flex-col items-center justify-start gap-1 px-0.5 pt-2.5 text-center text-[11px] leading-[1.1] font-medium ${
      on ? "text-gold-700 before:absolute before:top-0 before:h-[3px] before:w-9 before:rounded-b-full before:bg-gold-500" : "text-ink-600"
    }`;

  return (
    <div className="flex min-h-dvh">
      <ThemeSync theme={theme} />
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-ink-200 bg-paper-dark/80 px-3 py-5 lg:flex ${collapsed ? "w-[76px]" : "w-60"}`}>
        <div className={`flex h-10 shrink-0 items-center overflow-hidden ${collapsed ? "w-9 self-center" : "px-2"}`}>
          <Logo href={home} />
        </div>
        {badge && !collapsed && <p className="mt-3 px-3 text-xs font-semibold text-gold-600">{badge}</p>}
        <nav aria-label="Main" className="mt-7 flex flex-col gap-1">
          {sections.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              aria-current={active(s) ? "page" : undefined}
              title={collapsed ? s.label : undefined}
              className={`relative isolate flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium transition-colors active:bg-ink-200 ${
                active(s) ? "bg-ink-200 text-gold-700 before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-full before:bg-gold-500" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900"
              }`}
            >
              <Pending />
              <Icon d={s.icon} />
              <span className={collapsed ? "sr-only" : "whitespace-nowrap"}>{s.label}</span>
              <Count n={s.count} className={collapsed ? "absolute top-1 right-1" : "ml-auto"} />
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-2 pt-6">
          {!collapsed && <p className="truncate px-3 text-sm font-medium text-ink-700">{name}</p>}
          <ThemeToggle label={collapsed ? "hidden" : "shown"} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900" />
          <form action={signOut} onSubmit={leaveTheme}>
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
          <Logo href={home} />
          <div className="flex items-center gap-1">
          <ThemeToggle />
          <form action={signOut} onSubmit={leaveTheme}>
            <button type="submit" className="min-h-11 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-ink-600 hover:text-ink-900">
              Sign out
            </button>
          </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-14">{children}</main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-(--bar) pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {bar.map((s) => (
            <li key={s.href}>
              <Link href={s.href} aria-current={active(s) ? "page" : undefined} className={tab(active(s))}>
                <Pending />
                <Icon d={s.icon} />
                {s.label}
                <Count n={s.count} className="absolute top-1.5 left-1/2 ml-1.5" />
              </Link>
            </li>
          ))}
          {overflow && (
            <li>
              <MoreMenu sections={rest} active={active} className={tab(rest.some(active))} />
            </li>
          )}
        </ul>
      </nav>
    </div>
  );
}

function MoreMenu({ sections, active, className }: { sections: Section[]; active: (s: Section) => boolean; className: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={className}>
        <Icon d="M5 12h.01M12 12h.01M19 12h.01" />
        More
      </button>
      <dialog
        ref={ref}
        aria-label="More sections"
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === ref.current && setOpen(false)}
        className="m-0 mx-auto mt-auto w-full max-w-full rounded-t-3xl border border-b-0 border-ink-300 bg-white p-0 text-ink-900 backdrop:bg-black/70 sm:max-w-lg"
      >
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <ul className="space-y-1">
            {sections.map((s) => (
              <li key={s.href}>
                <Link
                  href={s.href}
                  onClick={() => setOpen(false)}
                  aria-current={active(s) ? "page" : undefined}
                  className={`flex min-h-14 items-center gap-4 rounded-xl px-4 font-medium ${active(s) ? "bg-ink-200 text-gold-700" : "hover:bg-ink-100"}`}
                >
                  <Icon d={s.icon} />
                  {s.label}
                  <Count n={s.count} className="ml-auto" />
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setOpen(false)} className="btn btn-outline mt-3 min-h-12 w-full">
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}
