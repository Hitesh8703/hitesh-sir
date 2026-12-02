"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

/*
 * Reads a PDF inside the tab, for browsers that have no PDF viewer of their own (they would
 * save the file instead of showing it). Pages are drawn only near the screen and released when
 * far away, so long PDFs stay light on a phone.
 */
export function PdfReader({ url, title, downloadHref }: { url: string; title: string; downloadHref: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(1);
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stop = false;
    let task: { destroy(): Promise<void> } | undefined;
    (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
      if (stop) return;
      const t = pdfjs.getDocument({ url, standardFontDataUrl: "/pdfjs/standard_fonts/", cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, wasmUrl: "/pdfjs/wasm/" });
      task = t;
      t.onProgress = ({ loaded: got, total }: { loaded: number; total: number }) => !stop && total > 0 && setLoaded(Math.min(100, Math.round((got / total) * 100)));
      const d = (await t.promise) as unknown as PDFDocumentProxy;
      const list: { w: number; h: number }[] = [];
      for (let i = 1; i <= d.numPages; i++) {
        const v = (await d.getPage(i)).getViewport({ scale: 1 });
        list.push({ w: v.width, h: v.height });
        if (stop) return;
        if (i === 1) {
          // Show at once with the first page's size; the exact sizes follow.
          setSizes(Array.from({ length: d.numPages }, () => ({ w: v.width, h: v.height })));
          setDoc(d);
        }
      }
      setSizes(list);
    })().catch(() => !stop && setFailed(true));
    return () => {
      stop = true;
      void task?.destroy();
    };
  }, [url]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const seen = useCallback((n: number) => setPage(n), []);
  const step = (by: number) => setZoom((z) => Math.min(4, Math.max(0.5, Math.round((z + by) * 100) / 100)));
  const button = "grid size-11 shrink-0 place-items-center rounded-lg text-xl font-semibold text-ink-900 active:bg-ink-200 disabled:opacity-40";

  return (
    <div className="flex h-dvh flex-col bg-[#0b1320]">
      <header className="flex items-center gap-1 border-b border-ink-200 bg-[#0d1726] px-2 py-1 pt-[max(0.25rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1 px-2">
          <h1 className="truncate text-sm font-semibold">{title}</h1>
          <p className="text-xs text-ink-600" aria-live="polite">
            {doc ? `Page ${page} of ${doc.numPages}` : failed ? "Could not open" : "Opening"}
          </p>
        </div>
        <button type="button" className={button} aria-label="Zoom out" disabled={!doc || zoom <= 0.5} onClick={() => step(-0.25)}>
          −
        </button>
        <button type="button" className="min-h-11 min-w-14 rounded-lg text-sm font-semibold active:bg-ink-200" aria-label="Fit to width" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className={button} aria-label="Zoom in" disabled={!doc || zoom >= 4} onClick={() => step(0.25)}>
          +
        </button>
        <a href={downloadHref} className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-gold-700 active:bg-ink-200">
          Download
        </a>
      </header>
      <div ref={area} className="flex-1 overflow-auto overscroll-contain">
        {failed ? (
          <div className="mx-auto max-w-sm space-y-4 px-6 py-16 text-center">
            <p className="text-lg font-semibold">This PDF could not be opened</p>
            <p className="text-ink-600">The private link may have expired, or the connection dropped.</p>
            <button type="button" className="btn btn-primary min-h-12 w-full" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : !doc || !width ? (
          <p className="py-20 text-center text-ink-600" role="status">
            Opening the PDF{loaded ? ` (${loaded}%)` : ""}
          </p>
        ) : (
          <div className="mx-auto w-fit space-y-2 py-2">
            {sizes.map((s, i) => (
              <Page key={i} doc={doc} n={i + 1} size={s} width={Math.min(width, 1100) * zoom} root={area} onSeen={seen} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Page({ doc, n, size, width, root, onSeen }: { doc: PDFDocumentProxy; n: number; size: { w: number; h: number }; width: number; root: React.RefObject<HTMLDivElement | null>; onSeen: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(n === 1);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const nearBy = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: root.current, rootMargin: "900px 0px" });
    const reading = new IntersectionObserver(([e]) => e.isIntersecting && onSeen(n), { root: root.current, rootMargin: "-45% 0px -45% 0px" });
    nearBy.observe(el);
    reading.observe(el);
    return () => {
      nearBy.disconnect();
      reading.disconnect();
    };
  }, [n, root, onSeen]);

  useEffect(() => {
    const el = box.current;
    if (!near || !el) return;
    let stop = false;
    let job: ReturnType<PDFPageProxy["render"]> | undefined;
    let canvas: HTMLCanvasElement | undefined;
    (async () => {
      const p = await doc.getPage(n);
      if (stop) return;
      // Sharp on high-resolution screens, but never so large that a phone runs out of memory.
      const wanted = (width / size.w) * Math.min(window.devicePixelRatio || 1, 2);
      const scale = Math.min(wanted, Math.sqrt(8_000_000 / (size.w * size.h)));
      const viewport = p.getViewport({ scale });
      canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = "block size-full";
      job = p.render({ canvas, viewport });
      await job.promise;
      if (!stop) el.replaceChildren(canvas);
    })().catch(() => {});
    return () => {
      stop = true;
      job?.cancel();
      if (canvas) canvas.width = canvas.height = 0; // give the memory back straight away
      el.replaceChildren();
    };
  }, [doc, n, near, width, size.w, size.h]);

  return <div ref={box} role="img" aria-label={`Page ${n}`} className="bg-[#fff]" style={{ width, height: (width * size.h) / size.w }} />;
}
