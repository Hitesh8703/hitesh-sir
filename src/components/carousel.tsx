"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Horizontal browsing built on the browser's own scrolling, so touch swiping is native and
 * smooth on every phone. Adds desktop arrows, mouse dragging, arrow keys, a position
 * indicator and a clearly emphasised active card. Position is the share of the distance scrolled,
 * so it is right both for centred cards (phones) and for a row of several cards (desktop).
 */
export function Carousel({ label, children, variant, start = 0 }: { label: string; children: ReactNode; variant: "subject" | "resource"; start?: number }) {
  const items = Children.toArray(children);
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(Math.min(start, Math.max(0, items.length - 1)));
  const [scrolls, setScrolls] = useState(true);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const target = useRef<number | null>(null); // where a running arrow movement is heading

  const go = useCallback((i: number, smooth = true) => {
    const t = track.current;
    if (!t || items.length < 2) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    t.scrollTo({ left: (Math.max(0, Math.min(items.length - 1, i)) / (items.length - 1)) * (t.scrollWidth - t.clientWidth), behavior: smooth && !reduce ? "smooth" : "auto" });
  }, [items.length]);

  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const max = t.scrollWidth - t.clientWidth;
      setScrolls(max > 4);
      setActive(max > 4 ? Math.round((t.scrollLeft / max) * (items.length - 1)) : 0);
    };
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      raf ||= requestAnimationFrame(measure);
      clearTimeout(idle);
      idle = setTimeout(() => (target.current = null), 900);
    };
    if (start > 0) go(start, false);
    measure();
    t.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(t);
    return () => { clearTimeout(idle); ro.disconnect(); t.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [go, start, items.length]);

  const step = (dir: number) => {
    const i = Math.max(0, Math.min(items.length - 1, (target.current ?? active) + dir));
    target.current = i;
    go(i);
  };

  const endDrag = () => {
    const d = drag.current, t = track.current;
    drag.current = null;
    if (!d || !t) return;
    t.classList.remove("hs-dragging");
    if (d.moved) {
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      const max = t.scrollWidth - t.clientWidth;
      const from = max > 4 ? Math.round((d.left / max) * (items.length - 1)) : 0;
      const delta = t.scrollLeft - d.left;
      go(active === from && Math.abs(delta) > 40 ? from + Math.sign(delta) : active); // a firm drag moves at least one card
    }
  };

  return (
    <div className={`hs-car hs-car-${variant}`} role="group" aria-roledescription="carousel" aria-label={label}>
      <div className="hs-car-view">
        <ul
          ref={track}
          className="hs-car-track"
          tabIndex={0}
          aria-label={`${label}: swipe or use the arrow keys`}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
            if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
          }}
          onPointerDown={(e) => {
            target.current = null; // a touch or drag takes over from the arrows
            if (e.pointerType !== "mouse" || e.button !== 0 || !track.current) return;
            drag.current = { x: e.clientX, left: track.current.scrollLeft, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current, t = track.current;
            if (!d || !t) return;
            if (!d.moved && Math.abs(e.clientX - d.x) > 6) {
              d.moved = true;
              t.classList.add("hs-dragging");
              t.setPointerCapture(e.pointerId);
            }
            if (d.moved) t.scrollLeft = d.left - (e.clientX - d.x);
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => { if (drag.current && !drag.current.moved) drag.current = null; }}
          onDragStart={(e) => e.preventDefault()}
          onClickCapture={(e) => {
            if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); }
          }}
        >
          {items.map((c, i) => (
            <li key={i} className="hs-car-item" data-active={i === active}>
              {c}
            </li>
          ))}
        </ul>
        {items.length > 1 && scrolls && (
          <>
            <button type="button" className="hs-car-arrow hs-car-prev" aria-label="Previous" disabled={active === 0} onClick={() => step(-1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <button type="button" className="hs-car-arrow hs-car-next" aria-label="Next" disabled={active === items.length - 1} onClick={() => step(1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </>
        )}
      </div>
      {items.length > 1 && scrolls && (
        <div className="hs-car-foot">
          <div className="hs-car-rail" aria-hidden="true">
            <span style={{ width: `${100 / items.length}%`, transform: `translateX(${active * 100}%)` }} />
          </div>
          <p>
            <span className="sr-only">Showing </span>
            {active + 1} <span>of {items.length}</span>
          </p>
        </div>
      )}
    </div>
  );
}
