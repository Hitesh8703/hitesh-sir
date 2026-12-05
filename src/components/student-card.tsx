"use client";

import "./student-card.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { CLASS_STYLE, FOIL_MASK, FRAME_MASK, RIM_MASK, cardLayers, frameSvg, svgImage, tierOf, type CardClass, type Decorations } from "@/lib/cards/art";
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

/** Phones with little memory or few processor cores: same card, fewer moving layers. */
function useWeakDevice() {
  const [weak, setWeak] = useState(false);
  useEffect(() => {
    const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const t = setTimeout(() => setWeak((n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 3 || !!n.connection?.saveData), 0);
    return () => clearTimeout(t);
  }, []);
  return weak;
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

/** Lettering variables for a class name: its own fill, glow and sheen, growing with the class. */
export function titleVars(cls: CardClass) {
  const t = CLASS_STYLE[cls].title, n = tierOf(cls);
  return { "--t-fill": t.fill, "--t-glow": t.glow, "--t-glow2": t.glow2, "--t-r1": `${(1.5 + n * 0.35).toFixed(2)}px`, "--t-r2": `${(3 + n * 0.9).toFixed(2)}px`, "--t-live": `${t.live || 1}s` } as Record<string, string>;
}

/** The class name in its own lettering (the same everywhere the card or its upgrade appears). */
function TierName({ cls, as: Tag = "span" }: { cls: CardClass; as?: "span" | "b" }) {
  return <Tag className={`hsc-tier${CLASS_STYLE[cls].title.live ? " hsc-tier-live" : ""}`} data-text={CLASS_STYLE[cls].name}>{CLASS_STYLE[cls].name}</Tag>;
}

/**
 * Pointer tilt. One animation loop eases the card toward where the pointer is and back to rest,
 * then stops; nothing keeps running while the card is still. Mouse and pen tilt on hover; touch
 * tilts only while a finger is down (a vertical swipe still scrolls the page and rests the card).
 */
function useTilt(ref: React.RefObject<HTMLDivElement | null>, reduce: boolean) {
  const st = useRef({ tx: 0.5, ty: 0.5, x: 0.5, y: 0.5, on: false, raf: 0, last: 0 });
  useEffect(() => {
    const s = st.current;
    return () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, []);
  const paint = () => {
    const el = ref.current, s = st.current;
    if (!el) return;
    const dx = s.x - 0.5, dy = s.y - 0.5;
    el.style.setProperty("--mx", `${(s.x * 100).toFixed(2)}%`);
    el.style.setProperty("--my", `${(s.y * 100).toFixed(2)}%`);
    el.style.setProperty("--rx", reduce ? "0deg" : `${(dx * 24).toFixed(3)}deg`);
    el.style.setProperty("--ry", reduce ? "0deg" : `${(-dy * 18).toFixed(3)}deg`);
    el.style.setProperty("--tx", reduce ? "0" : (dx * 2).toFixed(3));
    el.style.setProperty("--ty", reduce ? "0" : (dy * 2).toFixed(3));
    el.style.setProperty("--hyp", Math.min(1, Math.hypot(dx, dy) * 1.6).toFixed(3));
  };
  const step = (now: number) => {
    const s = st.current;
    const dt = Math.min(64, now - (s.last || now - 16));
    s.last = now;
    const k = reduce ? 1 : 1 - Math.exp(-dt / (s.on ? 90 : 160));
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    const done = Math.abs(s.tx - s.x) < 0.001 && Math.abs(s.ty - s.y) < 0.001;
    if (done) {
      s.x = s.tx;
      s.y = s.ty;
    }
    paint();
    if (!done) s.raf = requestAnimationFrame(step);
    else {
      s.raf = 0;
      if (!s.on) ref.current?.classList.remove("hsc-active");
    }
  };
  const kick = () => {
    const s = st.current;
    if (!s.raf) {
      s.last = 0;
      s.raf = requestAnimationFrame(step);
    }
  };
  const aim = (e: React.PointerEvent) => {
    const el = ref.current, s = st.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    s.tx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    s.ty = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    if (!s.on) {
      s.on = true;
      el.classList.add("hsc-active");
    }
    kick();
  };
  const rest = () => {
    const s = st.current;
    s.on = false;
    s.tx = 0.5;
    s.ty = 0.5;
    kick();
  };
  return {
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch" || st.current.on) aim(e);
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "touch") aim(e);
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (e.pointerType === "touch") rest();
    },
    onPointerLeave: rest,
    onPointerCancel: rest,
  };
}

const joinedText = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/**
 * A student's identity card. The artwork is generated deterministically (identical on
 * server and browser); interaction adds tilt, holographic foil, glare and particles.
 */
export function StudentCard({ data, reveal = false, idSuffix = "" }: { data: StudentCardData; reveal?: boolean; idSuffix?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const dust = useRef<HTMLDivElement>(null);
  const reduce = usePrefersReducedMotion();
  const lite = useWeakDevice();
  const [revealing, setRevealing] = useState(false);
  const c = CLASS_STYLE[data.cls];
  const p = `hsc${data.serial}${data.cls[0]}${idSuffix}`;
  // Everything that does not move is handed to the browser as one ready-made picture, so it is
  // drawn once instead of on every animation frame. Only moving emblem parts stay live.
  const { still, moving } = useMemo(() => cardLayers(p, data.cls), [p, data.cls]);
  // Keyed by value: a live refresh hands over a new (but equal) object and must not rebuild the frame.
  const decoKey = JSON.stringify(data.deco);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- decoKey stands for data.deco
  const frame = useMemo(() => svgImage(frameSvg(p, data.cls, data.serial, data.deco)), [p, data.cls, data.serial, decoKey]);
  const tilt = useTilt(ref, reduce);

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

  // Floating micro-particles (Diamond and above): drawn once on two sheets, which the graphics
  // chip then drifts and fades by itself. Nothing is redrawn while they move.
  const particles = c.particles;
  useEffect(() => {
    const sheets = dust.current?.querySelectorAll("canvas");
    if (reduce || lite || !sheets || !particles) return;
    const { n, hues, light } = particles;
    sheets.forEach((sheet, k) => {
      const ctx = sheet.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, 300, 940);
      for (let i = k; i < n; i += 2) {
        const x = Math.random() * 300, y = Math.random() * 470, size = Math.random() * 1.3 + 0.3;
        ctx.fillStyle = `hsla(${hues[(x | 0) % hues.length]} 100% ${light}% / ${0.4 + Math.random() * 0.4})`;
        // Drawn twice, one card apart, so the drift repeats without a seam.
        for (const top of [0, 470]) {
          ctx.beginPath();
          ctx.arc(x, y + top, size, 0, 6.28);
          ctx.fill();
        }
      }
    });
  }, [reduce, lite, particles]);

  // All card motion rests while the card is off screen.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.classList.toggle("hsc-rest", !e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const style = {
    "--hi": c.hi, "--lo": c.lo, "--ink": c.ink, "--glow": `${c.metal[3]}66`, "--socket": c.metal[3], "--rule": `${c.metal[3]}44`,
    "--rank-ink": c.metal[5], "--sweep-time": c.sweep, "--flash": c.flash, "--foil-mask": FOIL_MASK[c.foil], "--foil-size": c.foilSize,
    "--foil-rest": String(c.foilRest), "--foil-gain": tierOf(data.cls) >= 6 ? ".24" : ".5", "--frame-mask": FRAME_MASK, "--sweep": `${c.metal[2]}cc`,
    ...(c.foilGrad ? { "--foil-grad": c.foilGrad } : {}), ...(c.fx.includes("rim") ? { "--rim-mask": RIM_MASK } : {}),
    ...titleVars(data.cls), ...c.vars,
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
      className={`hsc hsc-${data.cls} ${revealing ? "hsc-reveal" : ""} ${lite ? "hsc-lite" : ""}`}
      data-tier={tierOf(data.cls)}
      style={style}
      role="img"
      aria-label={label}
    >
      {c.fx.includes("aura") && <div className="hsc-aura" />}
      <div className="hsc-shadow" />
      <div className="hsc-tilt">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated artwork, not a file */}
        <img className="hsc-layer hsc-baseL" src={still} alt="" width={300} height={470} decoding="async" />
        {moving && <div className="hsc-layer hsc-baseL" dangerouslySetInnerHTML={{ __html: moving }} />}
        {/* eslint-disable-next-line @next/next/no-img-element -- generated artwork, not a file */}
        <img className="hsc-layer hsc-frameL" src={frame} alt="" width={300} height={470} decoding="async" />
        {c.fx.includes("caustic") && <div className="hsc-layer hsc-caustic hsc-clip" />}
        {c.fx.includes("radiance") && <div className="hsc-layer hsc-radiance hsc-clip" />}
        {c.fx.includes("energy") && <div className="hsc-layer hsc-energy hsc-clip" />}
        {c.fx.includes("halo") && <div className="hsc-layer hsc-halo hsc-clip" />}
        {c.fx.includes("aurora") && <div className="hsc-layer hsc-aurora hsc-clip" />}
        <div className="hsc-layer hsc-foil hsc-clip" />
        {c.fx.includes("spectral") && <div className="hsc-layer hsc-spectral hsc-clip" />}
        {c.fx.includes("rim") && <div className="hsc-layer hsc-rim" />}
        <div className="hsc-layer hsc-sweep hsc-clip" />
        {c.fx.includes("sweep2") && <div className="hsc-layer hsc-sweep hsc-sweep2 hsc-clip" />}
        {particles && !reduce && !lite && (
          <div ref={dust} className="hsc-layer hsc-fx hsc-clip" style={{ "--drift": `${Math.round(40 / particles.speed)}s` } as React.CSSProperties}>
            <canvas width={300} height={940} />
            <canvas width={300} height={940} />
          </div>
        )}
        {c.fx.includes("comet") && <div className="hsc-layer hsc-comet hsc-clip" />}
        {c.fx.includes("flare") && <div className="hsc-layer hsc-flare" />}
        {c.fx.includes("glass") && <div className="hsc-layer hsc-glass hsc-clip" />}
        {data.secret && <div className="hsc-layer hsc-cipher hsc-clip" />}
        <div className="hsc-layer hsc-content">
          <div className="hsc-top">
            <div className="hsc-cls">
              <TierName cls={data.cls} />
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
      {/* Pointer input lands on this flat sheet that never moves, so the tilting artwork cannot pull
          the card out from under the pointer (no enter/leave flicker at the edges). */}
      <div className="hsc-hit" aria-hidden="true" {...tilt} />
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
    <div className={`hsc-evo hsc-evo-${data.cls} ${phase === "new" ? "hsc-evo-done" : ""}`} data-tier={tier} role="dialog" aria-modal="true" aria-label={`Your card was upgraded to ${c.name}`} style={{ "--evo-hi": c.hi, "--evo-glow": c.flash, "--evo-acc": c.accent, "--evo-charge": `${charge}ms`, ...titleVars(data.cls) } as React.CSSProperties}>
      <div className="hsc-evo-inner">
        <p className="hsc-evo-title">
          {phase === "old" ? "Your card is evolving…" : "Upgraded to"}
          {phase === "new" && <TierName cls={data.cls} as="b" />}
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
