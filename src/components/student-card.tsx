"use client";

import "./student-card.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { CLASS_STYLE, FOIL_MASK, FRAME_MASK, baseSvg, frameSvg, tierOf, type CardClass, type Decorations } from "@/lib/cards/art";
import { RARITY_STYLE, type Rarity } from "@/lib/accolades/types";
import { RarityMedal } from "@/components/rarity-medal";

export type StudentCardData = {
  studentId: string;
  name: string;
  serial: string; // "0007"
  cls: CardClass;
  /** Rank in the current semester (null when not taking part). */
  rank: number | null;
  joinedAt: string | null;
  papers: number;
  materials: number;
  distinct: number;
  medals: { id: string; name: string; artwork: string; rarity: Rarity }[];
  deco: Decorations;
  crown: boolean;
  secret: boolean;
};

/** Small class label for the leaderboard. */
export function CardChip({ cls }: { cls: CardClass }) {
  return (
    <span className={`hsc-chip hsc-chip-${cls}`} title={`${CLASS_STYLE[cls].name} identity card`}>
      <i aria-hidden="true" />
      {CLASS_STYLE[cls].name}
    </span>
  );
}

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}

function Crown({ p }: { p: string }) {
  return (
    <svg className="hsc-crown" viewBox="0 0 30 20" aria-hidden="true">
      <defs>
        <linearGradient id={`${p}-cr`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset=".5" stopColor="#f2c75c" />
          <stop offset="1" stopColor="#9a6a10" />
        </linearGradient>
      </defs>
      <path d="M2,18 L4,6 L10,12 L15,2 L20,12 L26,6 L28,18 Z" fill={`url(#${p}-cr)`} stroke="#5a3d0a" strokeWidth="1" />
      <circle cx="15" cy="2.5" r="1.8" fill="#fff" />
      <rect x="2" y="16" width="26" height="3" fill="#9a6a10" />
    </svg>
  );
}

const joinedText = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/**
 * A student's identity card. The artwork is generated deterministically (identical on
 * server and browser); interaction adds tilt, holographic foil, glare and particles.
 */
export function StudentCard({ data, reveal = false, idSuffix = "" }: { data: StudentCardData; reveal?: boolean; idSuffix?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = usePrefersReducedMotion();
  const [revealing, setRevealing] = useState(false);
  const c = CLASS_STYLE[data.cls];
  const p = `hsc${data.serial}${data.cls[0]}${idSuffix}`;
  const base = useMemo(() => baseSvg(p, data.cls), [p, data.cls]);
  const frame = useMemo(() => frameSvg(p, data.cls, data.serial, data.deco), [p, data.cls, data.serial, data.deco]);

  // Opening animation (once on mount; skipped with reduced motion).
  useEffect(() => {
    if (!reveal || reduce) return;
    const start = setTimeout(() => setRevealing(true), 30);
    const end = setTimeout(() => setRevealing(false), 1400);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [reveal, reduce]);

  // Floating micro-particles (Diamond and above), paused when off screen.
  const particles = c.particles;
  useEffect(() => {
    if (reduce || !canvas.current || !particles) return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const { n, hues, light, speed } = particles;
    const ps = Array.from({ length: n }, () => ({ x: Math.random() * 300, y: Math.random() * 470, r: Math.random() * 1.3 + 0.3, v: (Math.random() * 0.25 + 0.06) * speed, p: Math.random() * 6.28 }));
    let visible = true;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas.current);
    const tick = () => {
      if (visible) {
        ctx.clearRect(0, 0, 300, 470);
        for (const q of ps) {
          q.y -= q.v;
          q.p += 0.03;
          if (q.y < -4) {
            q.y = 474;
            q.x = Math.random() * 300;
          }
          ctx.fillStyle = `hsla(${hues[(q.x | 0) % hues.length]} 100% ${light}% / ${0.35 + 0.45 * Math.sin(q.p)})`;
          ctx.beginPath();
          ctx.arc(q.x + Math.sin(q.p) * 1.5, q.y, q.r, 0, 6.28);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [reduce, particles]);

  const move = (x: number, y: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (x - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (y - r.top) / r.height));
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    if (!reduce) {
      el.style.setProperty("--rx", `${(px - 0.5) * 28}deg`);
      el.style.setProperty("--ry", `${(0.5 - py) * 22}deg`);
    }
    el.style.setProperty("--hyp", Math.min(1, Math.hypot(px - 0.5, py - 0.5) * 1.6).toFixed(3));
  };
  const rest = () => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("hsc-active");
    for (const [k, v] of [["--rx", "0deg"], ["--ry", "0deg"], ["--hyp", "0"], ["--mx", "50%"], ["--my", "50%"]]) el.style.setProperty(k, v);
  };

  const style = {
    "--hi": c.hi, "--lo": c.lo, "--ink": c.ink, "--glow": `${c.metal[3]}66`, "--socket": c.metal[3], "--rule": `${c.metal[3]}44`,
    "--rank-ink": c.metal[5], "--sweep-time": c.sweep, "--flash": c.flash, "--foil-mask": FOIL_MASK[c.foil], "--foil-size": c.foilSize,
    "--foil-rest": String(c.foilRest), "--frame-mask": FRAME_MASK, "--sweep": `${c.metal[2]}cc`,
  } as React.CSSProperties;

  const label = [
    `${c.name} identity card for ${data.name}`,
    data.joinedAt && `joined ${joinedText(data.joinedAt)}`,
    data.rank !== null && `semester rank ${data.rank}`,
    `${data.papers} question papers and ${data.materials} study materials completed`,
    `${data.distinct} different accolades`,
    data.medals.length > 0 && `rarest accolades: ${data.medals.map((m) => `${m.name} (${RARITY_STYLE[m.rarity].label})`).join(", ")}`,
    `serial HS-26-${data.serial}`,
  ].filter(Boolean).join(", ");

  return (
    <div
      ref={ref}
      className={`hsc hsc-${data.cls} ${revealing ? "hsc-reveal" : ""}`}
      data-tier={tierOf(data.cls)}
      style={style}
      role="img"
      aria-label={label}
      onPointerMove={(e) => {
        ref.current?.classList.add("hsc-active");
        move(e.clientX, e.clientY);
      }}
      onPointerLeave={rest}
      onPointerCancel={rest}
      onPointerUp={(e) => {
        if (e.pointerType !== "mouse") rest();
      }}
    >
      <div className="hsc-shadow" />
      <div className="hsc-tilt">
        <div className="hsc-layer hsc-baseL" dangerouslySetInnerHTML={{ __html: base }} />
        <div className="hsc-layer hsc-frameL" dangerouslySetInnerHTML={{ __html: frame }} />
        {c.fx.includes("radiance") && <div className="hsc-layer hsc-radiance hsc-clip" />}
        {c.fx.includes("halo") && <div className="hsc-layer hsc-halo hsc-clip" />}
        {c.fx.includes("aurora") && <div className="hsc-layer hsc-aurora hsc-clip" />}
        <div className="hsc-layer hsc-foil hsc-clip" />
        {c.fx.includes("spectral") && <div className="hsc-layer hsc-spectral hsc-clip" />}
        <div className="hsc-layer hsc-sweep hsc-clip" />
        {c.fx.includes("sweep2") && <div className="hsc-layer hsc-sweep hsc-sweep2 hsc-clip" />}
        {particles && <canvas ref={canvas} className="hsc-layer hsc-fx" width={300} height={470} />}
        {c.fx.includes("glass") && <div className="hsc-layer hsc-glass hsc-clip" />}
        {data.secret && <div className="hsc-layer hsc-cipher hsc-clip" />}
        <div className="hsc-layer hsc-content">
          <div className="hsc-top">
            <div className="hsc-cls">
              {c.name}
              <small>{c.code}</small>
            </div>
            <div className="hsc-serial">
              <small>Serial</small>
              HS-26-{data.serial}
            </div>
          </div>
          <div className="hsc-name">
            <b data-len={data.name.length > 22 ? "l" : data.name.length > 15 ? "m" : "s"}>{data.name}</b>
            {data.joinedAt && <span>Joined {joinedText(data.joinedAt)}</span>}
          </div>
          {data.medals.length > 0 && (
            <div className="hsc-medals">
              {data.medals.map((m) => (
                <span key={m.id}>
                  <RarityMedal src={m.artwork} alt={m.name} size={48} rarity={m.rarity} lazy={false} />
                  <em>{m.name}</em>
                  <small>{RARITY_STYLE[m.rarity].label}</small>
                </span>
              ))}
            </div>
          )}
          <div className="hsc-stats">
            {data.rank !== null && (
              <div>
                <b>
                  {data.crown && <Crown p={p} />}#{data.rank}
                </b>
                <small>Sem. rank</small>
              </div>
            )}
            <div>
              <b>{data.distinct}</b>
              <small>Accolades</small>
            </div>
            <div>
              <b>{data.papers}</b>
              <small>Papers</small>
            </div>
            <div>
              <b>{data.materials}</b>
              <small>Materials</small>
            </div>
          </div>
        </div>
        <div className="hsc-layer hsc-glare hsc-clip" />
        <div className="hsc-layer hsc-flash hsc-clip" />
      </div>
    </div>
  );
}

/** One-time upgrade reveal: old card, burst of light, new card. */
export function CardEvolution({ data, from, onDone }: { data: StudentCardData; from: CardClass; onDone: () => void }) {
  const [phase, setPhase] = useState<"old" | "new">("old");
  const reduce = usePrefersReducedMotion();
  const c = CLASS_STYLE[data.cls];
  const tier = tierOf(data.cls);
  const button = useRef<HTMLButtonElement>(null);
  // Higher classes get a longer, richer charge-up before the new card is revealed.
  const charge = tier >= 11 ? 2900 : tier >= 9 ? 2300 : tier >= 6 ? 2000 : 1700;
  useEffect(() => {
    const t = setTimeout(() => setPhase("new"), reduce ? 0 : charge);
    return () => clearTimeout(t);
  }, [reduce, charge]);
  useEffect(() => {
    if (phase === "new") button.current?.focus();
  }, [phase]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);
  return (
    <div className={`hsc-evo hsc-evo-${data.cls} ${phase === "new" ? "hsc-evo-done" : ""}`} data-tier={tier} role="dialog" aria-modal="true" aria-label={`Your card was upgraded to ${c.name}`} style={{ "--evo-hi": c.hi, "--evo-glow": c.flash, "--evo-acc": c.accent, "--evo-charge": `${charge}ms` } as React.CSSProperties}>
      <div className="hsc-evo-inner">
        <p className="hsc-evo-title">
          {phase === "old" ? "Your card is evolving…" : "Upgraded to"}
          {phase === "new" && <b>{c.name}</b>}
        </p>
        <div className="hsc-evo-stage">
          <div className="hsc-evo-burst" />
          {tier >= 6 && <div className="hsc-evo-ring" />}
          {tier >= 8 && <div className="hsc-evo-ring hsc-evo-ring2" />}
          {tier >= 9 && <div className="hsc-evo-rays" />}
          {tier >= 11 && <div className="hsc-evo-ring hsc-evo-ring3" />}
          {phase === "old" ? (
            <div className="hsc-evo-out">
              <StudentCard data={{ ...data, cls: from }} idSuffix="old" />
            </div>
          ) : (
            <StudentCard data={data} reveal idSuffix="new" />
          )}
        </div>
        {phase === "new" && (
          <button ref={button} type="button" className="hsc-evo-btn" onClick={onDone}>
            Continue
          </button>
        )}
      </div>
    </div>
  );
}
