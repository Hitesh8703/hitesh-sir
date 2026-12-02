import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  const text = "text-ink-900";
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="Hitesh's Portal home">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-gold-400 to-[#a8842f] font-display text-base font-semibold text-[#14120a] shadow-sm ring-1 ring-gold-700/20">
        H
      </span>
      <span className={`font-display text-base font-semibold tracking-tight whitespace-nowrap min-[380px]:text-lg sm:text-xl ${text}`}>
        Hitesh&apos;s Portal
      </span>
    </Link>
  );
}
