// Generates the ten part 7 accolade artworks (Dec 2026) as square WebP files in public/accolades/.
// Run:  node scripts/accolade-art-elite.mjs        (needs Google Chrome or Microsoft Edge installed)
// Each piece is hand-built vector art (metal gradients, lighting, glow), rendered at 400×400.
// No text, letters or numbers. The subject sits inside the central circle used by the medal frames.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "accolades");
const SIZE = 400;
const f = (n) => Math.round(n * 100) / 100;

// Deterministic randomness so the art never changes between runs.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const lin = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = "") =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${extra}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;
const rad = (id, stops, cx = 0.5, cy = 0.5, r = 0.5, extra = "") =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" ${extra}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;

const COMMON = `
  <filter id="blur2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
  <filter id="blur4" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="blur8" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
  <filter id="blur16" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter>
  <filter id="drop" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity=".65"/></filter>
  <filter id="dropS" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".55"/></filter>`;

/** Soft rays from the centre, a vignette and drifting particles: the shared stage. */
function stage({ inner, mid, outer, ray = "#fff", rayOp = 0.06, rays = 28, dust = "#ffd27a", dustN = 40, seed = 1, cy = 200 }) {
  const r = rng(seed);
  let raysSvg = "";
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2, a1 = a0 + (Math.PI / rays) * 0.55;
    raysSvg += `<path d="M200 ${cy}L${f(200 + 420 * Math.cos(a0))} ${f(cy + 420 * Math.sin(a0))}L${f(200 + 420 * Math.cos(a1))} ${f(cy + 420 * Math.sin(a1))}Z"/>`;
  }
  let d = "";
  for (let i = 0; i < dustN; i++) {
    const x = r() * 400, y = r() * 400, s = 0.6 + r() * 1.8, o = 0.25 + r() * 0.6;
    d += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s)}" fill="${dust}" opacity="${f(o)}"/>`;
  }
  return {
    defs: rad("bgR", [[0, inner], [0.55, mid], [1, outer]], 0.5, cy / 400, 0.72) + rad("vig", [[0.55, "#000", 0], [1, "#000", 0.7]], 0.5, 0.5, 0.72),
    svg: `<rect width="400" height="400" fill="url(#bgR)"/><g fill="${ray}" opacity="${rayOp}">${raysSvg}</g><g>${d}</g>`,
    top: `<rect width="400" height="400" fill="url(#vig)"/>`,
  };
}

const svgDoc = (defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}"><defs>${COMMON}${defs}</defs>${body}</svg>`;

function sparkle(cx, cy, s, op = 1, color = "#fff") {
  return `<path d="M${cx} ${cy - s}Q${cx + s * 0.12} ${cy - s * 0.12} ${cx + s} ${cy}Q${cx + s * 0.12} ${cy + s * 0.12} ${cx} ${cy + s}Q${cx - s * 0.12} ${cy + s * 0.12} ${cx - s} ${cy}Q${cx - s * 0.12} ${cy - s * 0.12} ${cx} ${cy - s}Z" fill="${color}" opacity="${op}"/>`;
}

function gearPath(cx, cy, R, r, teeth, toothFrac = 0.5, hole = 0) {
  let d = "";
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const w = step * toothFrac * 0.5, ws = w * 0.72;
    const pts = [[r, a - w * 1.25], [R, a - ws], [R, a + ws], [r, a + w * 1.25]];
    pts.forEach(([rr, aa], k) => (d += `${i === 0 && k === 0 ? "M" : "L"}${f(cx + rr * Math.cos(aa))} ${f(cy + rr * Math.sin(aa))}`));
    const a2 = a + step - w * 1.25;
    d += `A${r} ${r} 0 0 1 ${f(cx + r * Math.cos(a2))} ${f(cy + r * Math.sin(a2))}`;
  }
  d += "Z";
  if (hole) d += `M${cx + hole} ${cy}A${hole} ${hole} 0 1 0 ${cx - hole} ${cy}A${hole} ${hole} 0 1 0 ${cx + hole} ${cy}Z`;
  return d;
}

const A = {};

// ------------------------------------------------------------------ 1. The Vanguard
A.vanguard = () => {
  const st = stage({ inner: "#7a0d1c", mid: "#3a0510", outer: "#0d0105", ray: "#ffb35c", rayOp: 0.07, dust: "#ffcf6e", dustN: 55, seed: 11 });
  const defs =
    st.defs +
    lin("vgGoldL", [[0, "#fff4c2"], [0.35, "#ffd35a"], [0.7, "#d69a1c"], [1, "#8a5a06"]], 0, 0, 1, 1) +
    lin("vgGoldR", [[0, "#e2a92a"], [0.5, "#9c6608"], [1, "#4e2e02"]], 0, 0, 1, 1) +
    lin("vgShaft", [[0, "#2a0208"], [0.3, "#a3132a"], [0.45, "#ff5a6e"], [0.6, "#8c0f22"], [1, "#1c0105"]], 0, 0, 1, 0) +
    lin("vgBand", [[0, "#7a4d06"], [0.4, "#ffe28a"], [0.6, "#f0b532"], [1, "#6b4204"]], 0, 0, 1, 0) +
    lin("vgStreak", [[0, "#ffd36e", 0.9], [1, "#ffd36e", 0]]) +
    lin("vgStreakR", [[0, "#ff4258", 0.8], [1, "#ff4258", 0]]) +
    lin("vgChev", [[0, "#ff6a7a"], [0.3, "#c0142c"], [0.65, "#6e0614"], [1, "#2a0207"]], 0, 0, 1, 1) +
    rad("vgGem", [[0, "#ffd0d6"], [0.35, "#ff2d4b"], [0.8, "#8a0016"], [1, "#3d000a"]], 0.38, 0.32, 0.7) +
    rad("vgAura", [[0, "#ffe9a8", 0.95], [0.4, "#ffb938", 0.45], [1, "#ff7a00", 0]]) +
    rad("vgTip", [[0, "#ffffff"], [0.3, "#fff1b8", 0.9], [1, "#ffc94a", 0]]);
  // Built pointing straight up around (200,200), then turned 45° to point up and right.
  const blade = "M200 14L224 104L229 132Q226 158 200 176Q174 158 171 132L176 104Z";
  const right = "M200 14L224 104L229 132Q226 158 200 176Z";
  const inlay = "M200 62L211 112L213 136Q210 152 200 160Q190 152 187 136L189 112Z";
  const wings = "M186 180L150 196L156 210L190 198ZM214 180L250 196L244 210L210 198Z";
  const chevron = (y, op) => `<path d="M128 ${y + 72}L200 ${y}L272 ${y + 72}L272 ${y + 104}L200 ${y + 32}L128 ${y + 104}Z" fill="url(#vgChev)" stroke="#ffd36e" stroke-width="2.2" stroke-linejoin="round" opacity="${op}"/><path d="M133 ${y + 74}L200 ${y + 7}L267 ${y + 74}" fill="none" stroke="#fff" stroke-width="1.4" opacity="${op * 0.45}"/>`;
  let streaks = "";
  const r = rng(5);
  for (let i = 0; i < 9; i++) {
    const x = 136 + i * 16 + (r() - 0.5) * 6;
    if (x > 182 && x < 218) continue;
    const y0 = 120 + r() * 80, len = 110 + r() * 120;
    streaks += `<rect x="${f(x)}" y="${f(y0)}" width="${f(1.5 + r() * 2.5)}" height="${f(len)}" rx="1.5" fill="url(#${i % 3 ? "vgStreak" : "vgStreakR"})" opacity="${f(0.35 + r() * 0.45)}"/>`;
  }
  let arcs = "";
  for (let i = 0; i < 3; i++) {
    const y = 70 + i * 26, w = 52 + i * 18;
    arcs += `<path d="M${200 - w} ${y + 40}Q200 ${y - 22} ${200 + w} ${y + 40}" fill="none" stroke="#ffd36e" stroke-width="${2.4 - i * 0.6}" opacity="${0.75 - i * 0.2}" stroke-linecap="round"/>`;
  }
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="150" fill="#ff2a3f" opacity=".12" filter="url(#blur16)"/>
    <g transform="rotate(45 200 200)">
      <g filter="url(#blur2)">${streaks}</g>
      <g filter="url(#drop)">${chevron(214, 0.45)}${chevron(164, 0.9)}</g>
      <ellipse cx="200" cy="104" rx="74" ry="100" fill="url(#vgAura)" opacity=".5" filter="url(#blur8)"/>
      <g filter="url(#blur2)" opacity=".9">${arcs}</g>
      <g filter="url(#drop)">
        <rect x="190" y="196" width="20" height="168" rx="7" fill="url(#vgShaft)"/>
        <rect x="190" y="196" width="5" height="168" rx="2.5" fill="#fff" opacity=".2"/>
        ${[250, 300, 342].map((y) => `<rect x="186" y="${y}" width="28" height="11" rx="4" fill="url(#vgBand)"/><rect x="186" y="${y}" width="28" height="3" rx="1.5" fill="#fff" opacity=".45"/>`).join("")}
        <path d="M190 362h20l-3 14q-7 8-14 0z" fill="url(#vgGoldL)"/>
        <path d="${wings}" fill="url(#vgGoldL)" stroke="#5c3803" stroke-width="1.2"/>
        <path d="M184 172h32l-4 28h-24z" fill="url(#vgBand)" stroke="#5c3803" stroke-width="1.2"/>
        <rect x="186" y="181" width="28" height="3.5" fill="#5c3803" opacity=".55"/>
        <rect x="187" y="190" width="26" height="3" fill="#5c3803" opacity=".55"/>
        <path d="${blade}" fill="url(#vgGoldL)" stroke="#5c3803" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="${right}" fill="url(#vgGoldR)" opacity=".92"/>
        <path d="${inlay}" fill="#6d0010" stroke="#ffcf5a" stroke-width="1.4"/>
        <path d="M200 66L210 113L212 136Q209 150 200 157Z" fill="#b5001c" opacity=".85"/>
        <path d="M200 20L200 172" stroke="#fff6cf" stroke-width="1.4" opacity=".85"/>
        <path d="M197 30L177 104L174 130" stroke="#fff" stroke-width="2.4" fill="none" opacity=".6" stroke-linecap="round"/>
        <ellipse cx="200" cy="168" rx="9" ry="10.5" fill="url(#vgGem)" stroke="#ffd36e" stroke-width="1.5"/>
        <ellipse cx="197" cy="164" rx="2.6" ry="3.3" fill="#fff" opacity=".8"/>
      </g>
      <circle cx="200" cy="18" r="20" fill="url(#vgTip)"/>
      ${sparkle(200, 18, 24, 0.95)}
    </g>
    ${sparkle(118, 268, 6, 0.7, "#ffd36e")}${sparkle(300, 86, 5, 0.8, "#ffd36e")}${sparkle(332, 150, 3.5, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 2. The Challenger
A.challenger = () => {
  const st = stage({ inner: "#3a4252", mid: "#151a23", outer: "#05070b", ray: "#dfe8ff", rayOp: 0.045, dust: "#cfd8ea", dustN: 30, seed: 22, cy: 170 });
  const defs =
    st.defs +
    lin("chSilver", [[0, "#ffffff"], [0.18, "#e9edf3"], [0.42, "#9aa3b1"], [0.5, "#5b6472"], [0.58, "#c9d0da"], [0.8, "#f4f6f9"], [1, "#7c8594"]], 0, 0, 1, 1) +
    lin("chSilverV", [[0, "#f7f9fc"], [0.5, "#aab2bf"], [1, "#545c69"]]) +
    lin("chBlack", [[0, "#5b616c"], [0.25, "#16181d"], [0.5, "#2c3038"], [0.55, "#000"], [0.8, "#3a3f49"], [1, "#0b0c0f"]], 0, 0, 1, 0) +
    lin("chRim", [[0, "#0d0f13"], [0.45, "#8d96a6"], [0.55, "#e9eef6"], [1, "#0d0f13"]], 0, 0, 1, 0) +
    lin("chFloor", [[0, "#9fb0d0", 0.28], [1, "#9fb0d0", 0]]) +
    rad("chSpot", [[0, "#dfe9ff", 0.5], [1, "#dfe9ff", 0]]);
  // Chessboard floor in perspective.
  let floor = "";
  const rows = 6, cols = 10;
  for (let i = 0; i < rows; i++) {
    const y0 = 300 + Math.pow(i / rows, 1.6) * 100, y1 = 300 + Math.pow((i + 1) / rows, 1.6) * 100;
    const w0 = 150 + i * 70, w1 = 150 + (i + 1) * 70;
    for (let j = 0; j < cols; j++) {
      if ((i + j) % 2) continue;
      const a0 = 200 - w0 + (2 * w0 * j) / cols, a1 = 200 - w0 + (2 * w0 * (j + 1)) / cols;
      const b0 = 200 - w1 + (2 * w1 * j) / cols, b1 = 200 - w1 + (2 * w1 * (j + 1)) / cols;
      floor += `<path d="M${f(a0)} ${f(y0)}L${f(a1)} ${f(y0)}L${f(b1)} ${f(y1)}L${f(b0)} ${f(y1)}Z"/>`;
    }
  }
  const head = "M252 262C262 230 266 190 258 150C254 128 248 110 244 96L238 72L225 99C210 97 186 103 168 117C150 131 132 155 120 177C112 191 109 205 117 214L131 215L139 208C145 214 150 220 157 222C166 226 173 222 181 216C177 232 165 248 156 262Z";
  const body = `
    ${st.svg}
    <ellipse cx="200" cy="120" rx="150" ry="120" fill="url(#chSpot)"/>
    <g fill="url(#chFloor)">${floor}</g>
    <ellipse cx="200" cy="334" rx="96" ry="14" fill="#000" opacity=".6" filter="url(#blur4)"/>
    <g filter="url(#drop)">
      <path d="M116 322Q116 304 136 300H264Q284 304 284 322V326Q284 336 264 338H136Q116 336 116 326Z" fill="url(#chBlack)"/>
      <rect x="118" y="321" width="164" height="3" rx="1.5" fill="url(#chRim)" opacity=".9"/>
      <path d="M134 300Q134 288 150 286H250Q266 288 266 300Z" fill="url(#chSilverV)"/>
      <rect x="140" y="292" width="120" height="2" fill="#fff" opacity=".6"/>
      <path d="M150 286L156 262H246L252 286Z" fill="url(#chBlack)"/>
      <rect x="152" y="270" width="98" height="2" fill="url(#chRim)" opacity=".8"/>
      <path d="${head}" fill="url(#chSilver)" stroke="#3c434e" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M246 112C258 150 260 206 246 260L234 260C246 208 246 158 236 120Z" fill="url(#chBlack)" opacity=".96"/>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${237 + i * 0.4} ${124 + i * 20}Q${249} ${130 + i * 20} ${255 - Math.abs(i - 3) * 1.4} ${128 + i * 20}" stroke="#c3cbd8" stroke-width="1.4" fill="none" opacity=".75"/>`).join("")}
      <path d="M239 78L232 98" stroke="#fff" stroke-width="1.8" opacity=".75" stroke-linecap="round"/>
      <path d="M232 100L238 88L240 104Z" fill="#2c323b" opacity=".7"/>
      <path d="M170 121C152 135 134 158 123 180" stroke="#fff" stroke-width="3.5" fill="none" opacity=".8" stroke-linecap="round"/>
      <path d="M166 132C176 124 192 122 204 128" stroke="#4a515d" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>
      <ellipse cx="190" cy="186" rx="26" ry="22" fill="#fff" opacity=".14"/>
      <path d="M168 206C180 214 196 214 208 204" stroke="#2c323b" stroke-width="2" fill="none" opacity=".55" stroke-linecap="round"/>
      <path d="M181 216C196 206 214 204 228 210" stroke="#2c323b" stroke-width="2" fill="none" opacity=".45"/>
      <path d="M131 215L139 208" stroke="#1c2027" stroke-width="2" stroke-linecap="round"/>
      <path d="M170 142Q182 133 194 141Q182 149 170 142Z" fill="#0b0d10" stroke="#9aa3b1" stroke-width="1"/>
      <circle cx="185" cy="140.5" r="2" fill="#dbe6ff"/>
      <ellipse cx="121" cy="200" rx="4.5" ry="3" fill="#15181d" transform="rotate(-35 121 200)"/>
      <path d="M116 194C116 186 120 180 126 178" stroke="#fff" stroke-width="1.5" fill="none" opacity=".6"/>
      <path d="M160 250C190 238 214 238 238 246" stroke="#000" stroke-width="10" opacity=".25" fill="none" filter="url(#blur2)"/>
    </g>
    ${sparkle(126, 168, 7, 0.85)}${sparkle(246, 96, 5, 0.9)}${sparkle(276, 300, 4, 0.6)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 3. The Pace Setter
A["pace-setter"] = () => {
  const st = stage({ inner: "#4a3210", mid: "#1d1306", outer: "#070401", ray: "#ffd98a", rayOp: 0.05, dust: "#ffd98a", dustN: 35, seed: 33 });
  const defs =
    st.defs +
    lin("psGold", [[0, "#fff3c0"], [0.3, "#f7cd55"], [0.6, "#c58d1b"], [1, "#6d4505"]], 0, 0, 1, 1) +
    lin("psGoldD", [[0, "#d9a531"], [0.5, "#8d5d0b"], [1, "#3e2603"]], 0, 0, 1, 1) +
    rad("psFace", [[0, "#2b1d0a"], [0.75, "#170f05"], [1, "#0a0602"]]) +
    lin("psRing", [[0, "#fff7d6"], [0.5, "#e2ae35"], [1, "#7a4f07"]]) +
    lin("psHand", [[0, "#fffbe6"], [1, "#d29a24"]], 0, 0, 1, 0) +
    rad("psCap", [[0, "#fff8da"], [0.5, "#f0bd45"], [1, "#7a4f07"]], 0.35, 0.35, 0.7) +
    rad("psGlow", [[0, "#ffd77a", 0.6], [1, "#ffd77a", 0]]);
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    const r0 = big ? 70 : 76, r1 = 84;
    return `<line x1="${f(200 + r0 * Math.cos(a))}" y1="${f(200 + r0 * Math.sin(a))}" x2="${f(200 + r1 * Math.cos(a))}" y2="${f(200 + r1 * Math.sin(a))}" stroke="${big ? "#ffe08a" : "#b8862a"}" stroke-width="${big ? 3.2 : 1.2}" stroke-linecap="round"/>`;
  }).join("");
  const spokes = (cx, cy, r0, r1, n, rot = 0) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2, b = a + (Math.PI * 2) / n * 0.62;
      d += `M${f(cx + r0 * Math.cos(a))} ${f(cy + r0 * Math.sin(a))}L${f(cx + r1 * Math.cos(a))} ${f(cy + r1 * Math.sin(a))}A${r1} ${r1} 0 0 1 ${f(cx + r1 * Math.cos(b))} ${f(cy + r1 * Math.sin(b))}L${f(cx + r0 * Math.cos(b))} ${f(cy + r0 * Math.sin(b))}A${r0} ${r0} 0 0 0 ${f(cx + r0 * Math.cos(a))} ${f(cy + r0 * Math.sin(a))}Z`;
    }
    return d;
  };
  const smallGear = (cx, cy, R, teeth, fill, rot) =>
    `<g transform="rotate(${rot} ${cx} ${cy})"><path d="${gearPath(cx, cy, R, R * 0.84, teeth, 0.55)}" fill="${fill}" stroke="#3e2603" stroke-width="1.2"/>
     <path d="${spokes(cx, cy, R * 0.26, R * 0.66, 5)}" fill="#0b0703" opacity=".85"/>
     <circle cx="${cx}" cy="${cy}" r="${R * 0.84}" fill="none" stroke="#fff3c0" stroke-width="1" opacity=".35"/>
     <circle cx="${cx}" cy="${cy}" r="${R * 0.2}" fill="url(#psCap)"/></g>`;
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="170" fill="url(#psGlow)"/>
    ${smallGear(312, 118, 58, 14, "url(#psGoldD)", 8)}
    ${smallGear(96, 292, 64, 16, "url(#psGoldD)", 4)}
    ${smallGear(306, 300, 40, 11, "url(#psGold)", 12)}
    <g filter="url(#drop)">
      <path d="${gearPath(200, 200, 150, 134, 24, 0.55)}" fill="url(#psGold)" stroke="#5c3a04" stroke-width="1.5"/>
      <circle cx="200" cy="200" r="132" fill="none" stroke="#fff3c0" stroke-width="1.2" opacity=".5"/>
      <path d="${spokes(200, 200, 100, 126, 8, 0.2)}" fill="#0b0703" opacity=".9"/>
      <circle cx="200" cy="200" r="100" fill="url(#psRing)"/>
      <circle cx="200" cy="200" r="94" fill="url(#psFace)" stroke="#5c3a04" stroke-width="1.5"/>
      <circle cx="200" cy="200" r="64" fill="none" stroke="#c89530" stroke-width="1" opacity=".55"/>
      <path d="${gearPath(200, 200, 56, 48, 18, 0.5)}" fill="#3a2706" opacity=".9"/>
      <path d="${spokes(200, 200, 14, 42, 6)}" fill="#120c04"/>
      ${ticks}
      <g filter="url(#dropS)">
        <path d="M200 200L196 192L200 128L204 192Z" fill="url(#psHand)" transform="rotate(-48 200 200)"/>
        <path d="M200 200L197.5 192L200 116L202.5 192Z" fill="url(#psHand)" transform="rotate(62 200 200)"/>
        <path d="M200 214L199 200L200 112L201 200Z" fill="#ff6b3d" transform="rotate(150 200 200)"/>
      </g>
      <circle cx="200" cy="200" r="9" fill="url(#psCap)" stroke="#5c3a04"/>
      <circle cx="197" cy="197" r="2.5" fill="#fff" opacity=".85"/>
      <path d="M118 140A96 96 0 0 1 250 108" stroke="#fff" stroke-width="5" opacity=".18" fill="none" stroke-linecap="round"/>
      <path d="M84 120A150 150 0 0 1 180 54" stroke="#fff" stroke-width="3" opacity=".35" fill="none" stroke-linecap="round"/>
    </g>
    ${sparkle(138, 92, 7, 0.9)}${sparkle(282, 236, 4.5, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 4. Benchmark Breaker
A["benchmark-breaker"] = () => {
  const st = stage({ inner: "#3c1478", mid: "#140530", outer: "#04010c", ray: "#c9a2ff", rayOp: 0.05, dust: "#d8b8ff", dustN: 60, seed: 44 });
  const P = ["#1d0748", "#3b0f86", "#5b21b6", "#7c3aed", "#9d6bff", "#c4a5ff", "#ead9ff"];
  const defs =
    st.defs +
    lin("bbOver", [[0, "#ffffff", 0.35], [0.45, "#ffffff", 0], [1, "#1a0040", 0.45]], 0, 0, 0.6, 1) +
    rad("bbCore", [[0, "#ffffff"], [0.25, "#f0e2ff", 0.95], [0.6, "#b57bff", 0.5], [1, "#7c3aed", 0]]) +
    lin("bbRay", [[0, "#efe2ff", 0.85], [1, "#a970ff", 0]], 0, 0, 1, 0) +
    rad("bbHalo", [[0, "#a855f7", 0.55], [1, "#a855f7", 0]]);
  const g = [92, 132, 168, 200, 232, 268, 308];
  const GY = 172, TY = 126, CU = [200, 330];
  const crown = [
    [[g[0], GY], [156, TY], [g[1], GY]],
    [[g[1], GY], [156, TY], [186, TY], [g[2], GY]],
    [[g[2], GY], [186, TY], [g[3], GY]],
    [[g[3], GY], [186, TY], [214, TY]],
    [[g[3], GY], [214, TY], [g[4], GY]],
    [[g[4], GY], [214, TY], [244, TY], [g[5], GY]],
    [[g[5], GY], [244, TY], [g[6], GY]],
  ];
  const crownFill = [4, 5, 3, 6, 4, 2, 3];
  const pav = [];
  for (let i = 0; i < g.length - 1; i++) {
    const mx = (g[i] + g[i + 1]) / 2, my = GY + 64;
    const kx = 200 + (mx - 200) * 0.45;
    pav.push([[g[i], GY + 6], [g[i + 1], GY + 6], [kx, my]]);
    pav.push([[g[i], GY + 6], [kx, my], CU]);
    pav.push([[g[i + 1], GY + 6], [kx, my], CU]);
  }
  const pavFill = [3, 2, 4, 5, 3, 1, 2, 4, 3, 6, 4, 2, 3, 2, 5, 4, 1, 3];
  const poly = (pts, fill, extra = "") => `<path d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z" fill="${fill}" ${extra}/>`;
  const shard = [[232, 178], [308, 178], [262, 236]];
  const shardMoved = shard.map(([x, y]) => [x + 22, y + 12]);
  const crackLines = [
    "M222 196L206 214L214 232L196 254L204 276L192 300",
    "M222 196L246 206L258 226L280 236",
    "M222 196L218 170L230 152L224 132",
    "M222 196L190 188L170 204L140 196L118 206",
    "M206 214L178 236L168 262",
    "M214 232L236 254L232 280",
  ];
  const r = rng(7);
  let rays = "";
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.9;
    const len = 120 + r() * 120, w = 0.05 + r() * 0.08;
    rays += `<path d="M222 196L${f(222 + len * Math.cos(a - w))} ${f(196 + len * Math.sin(a - w))}L${f(222 + len * Math.cos(a + w))} ${f(196 + len * Math.sin(a + w))}Z" fill="#d7b6ff" opacity="${f(0.12 + r() * 0.25)}"/>`;
  }
  let sparks = "";
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = 40 + r() * 150;
    sparks += `<circle cx="${f(222 + d * Math.cos(a))}" cy="${f(196 + d * Math.sin(a) * 0.9)}" r="${f(0.8 + r() * 2.2)}" fill="${r() > 0.5 ? "#fff" : "#d9b8ff"}" opacity="${f(0.4 + r() * 0.6)}"/>`;
  }
  const body = `
    ${st.svg}
    <circle cx="210" cy="210" r="160" fill="url(#bbHalo)"/>
    <g filter="url(#blur4)">${rays}</g>
    <g filter="url(#drop)">
      ${crown.map((p, i) => poly(p, P[crownFill[i]], `stroke="#2a0b62" stroke-width=".8"`)).join("")}
      <path d="M156 ${TY}L244 ${TY}L240 ${TY - 5}L160 ${TY - 5}Z" fill="${P[6]}"/>
      <path d="M${g[0]} ${GY}L${g[6]} ${GY}L${g[6]} ${GY + 6}L${g[0]} ${GY + 6}Z" fill="${P[5]}"/>
      ${pav.map((p, i) => poly(p, P[pavFill[i % pavFill.length]], `stroke="#2a0b62" stroke-width=".8"`)).join("")}
      <path d="M${g[0]} ${GY}L156 ${TY}L244 ${TY}L${g[6]} ${GY}L${g[6]} ${GY + 6}L${CU[0]} ${CU[1]}L${g[0]} ${GY + 6}Z" fill="url(#bbOver)"/>
      ${poly(shard, "url(#bbCore)")}
    </g>
    <g filter="url(#blur4)" stroke="#c18cff" stroke-width="7" fill="none" stroke-linejoin="round" opacity=".95">${crackLines.map((d) => `<path d="${d}"/>`).join("")}</g>
    <g stroke="#ffffff" stroke-width="1.8" fill="none" stroke-linejoin="round">${crackLines.map((d) => `<path d="${d}"/>`).join("")}</g>
    <path d="M${shard.map(([x, y]) => `${x} ${y}`).join("L")}Z" fill="none" stroke="#fff" stroke-width="2" filter="url(#blur2)"/>
    <g filter="url(#dropS)" transform="rotate(9 ${shardMoved[0][0]} ${shardMoved[0][1]})">
      ${poly(shardMoved, P[4], `stroke="#e9d5ff" stroke-width="1.2"`)}
      ${poly([shardMoved[0], [shardMoved[0][0] + 30, shardMoved[0][1]], shardMoved[2]], P[2])}
      ${poly([[shardMoved[1][0] - 18, shardMoved[1][1]], shardMoved[1], shardMoved[2]], P[5], `opacity=".85"`)}
    </g>
    <circle cx="222" cy="196" r="34" fill="url(#bbCore)"/>
    ${sparkle(222, 196, 30, 1)}
    <g>${sparks}</g>
    ${sparkle(160, 140, 6, 0.9)}${sparkle(118, 230, 4, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 5. The Triple Crown
A["triple-crown"] = () => {
  const st = stage({ inner: "#2c1d5c", mid: "#110a28", outer: "#04020c", ray: "#ffe1a0", rayOp: 0.05, dust: "#ffe1a0", dustN: 45, seed: 55, cy: 190 });
  const metals = {
    gold: [["#fff5c8"], ["#f7cf57"], ["#c88f18"], ["#6b4404"]],
    plat: [["#ffffff"], ["#e3e9f2"], ["#9aa6b6"], ["#4b5564"]],
    dark: [["#9aa1ad"], ["#3c414b"], ["#16181d"], ["#000000"]],
  };
  let defs = st.defs + rad("tcGlow", [[0, "#ffd77a", 0.45], [1, "#ffd77a", 0]]);
  for (const [k, m] of Object.entries(metals)) {
    defs += lin(`tc_${k}`, [[0, m[0][0]], [0.35, m[1][0]], [0.75, m[2][0]], [1, m[3][0]]]);
    defs += lin(`tc_${k}H`, [[0, m[3][0]], [0.3, m[1][0]], [0.5, m[0][0]], [0.7, m[1][0]], [1, m[3][0]]], 0, 0, 1, 0);
  }
  const gems = { ruby: ["#ffd1d8", "#ff2448", "#7a0016"], sapphire: ["#dbe8ff", "#2f6bff", "#0b1f66"], emerald: ["#d4ffe9", "#13c27a", "#04432a"] };
  for (const [k, [a, b, c]] of Object.entries(gems)) defs += rad(`tg_${k}`, [[0, a], [0.4, b], [1, c]], 0.35, 0.3, 0.75);
  const crown = (cx, base, w, h, metal, gem, rot, s = 1) => {
    const L = cx - w / 2, R = cx + w / 2, BT = base - h * 0.24, T = base - h;
    const tips = [0, 0.25, 0.5, 0.75, 1].map((u, i) => [L + u * w + (i === 0 ? -w * 0.05 : i === 4 ? w * 0.05 : 0), T + (i === 2 ? -h * 0.1 : i % 2 ? h * 0.12 : h * 0.18)]);
    let d = `M${f(L)} ${f(BT)}L${f(tips[0][0])} ${f(tips[0][1])}`;
    for (let i = 0; i < 4; i++) {
      const vx = (tips[i][0] + tips[i + 1][0]) / 2, vy = BT - h * 0.3;
      d += `Q${f(vx - w * 0.04)} ${f(vy + h * 0.05)} ${f(vx)} ${f(vy)}Q${f(vx + w * 0.04)} ${f(vy + h * 0.05)} ${f(tips[i + 1][0])} ${f(tips[i + 1][1])}`;
    }
    d += `L${f(R)} ${f(BT)}Z`;
    const orbs = tips.map(([x, y], i) => `<circle cx="${f(x)}" cy="${f(y - (i === 2 ? 9 : 5) * s)}" r="${f((i === 2 ? 9 : 6) * s)}" fill="url(#tc_${metal})" stroke="#000" stroke-opacity=".35" stroke-width="1"/><circle cx="${f(x - 2 * s)}" cy="${f(y - (i === 2 ? 12 : 7) * s)}" r="${f(2.2 * s)}" fill="#fff" opacity=".7"/>`).join("");
    const band = `<rect x="${f(L - 2)}" y="${f(BT)}" width="${f(w + 4)}" height="${f(h * 0.24)}" rx="${f(5 * s)}" fill="url(#tc_${metal}H)" stroke="#000" stroke-opacity=".4"/>`;
    const pearls = Array.from({ length: 11 }, (_, i) => `<circle cx="${f(L + 4 + (i * (w - 8)) / 10)}" cy="${f(BT + 3 * s)}" r="${f(2 * s)}" fill="#fffaf0" opacity=".9"/>`).join("");
    const side = [0.2, 0.8].map((u) => `<circle cx="${f(L + u * w)}" cy="${f(BT + h * 0.13)}" r="${f(6 * s)}" fill="url(#tg_${gem})" stroke="#000" stroke-opacity=".4"/>`).join("");
    const main = `<path d="M${f(cx)} ${f(BT + h * 0.02)}L${f(cx + 11 * s)} ${f(BT + h * 0.12)}L${f(cx)} ${f(BT + h * 0.235)}L${f(cx - 11 * s)} ${f(BT + h * 0.12)}Z" fill="url(#tg_${gem})" stroke="#fff" stroke-opacity=".5"/><path d="M${f(cx - 4 * s)} ${f(BT + h * 0.07)}L${f(cx)} ${f(BT + h * 0.04)}L${f(cx + 3 * s)} ${f(BT + h * 0.08)}Z" fill="#fff" opacity=".75"/>`;
    const topGem = `<circle cx="${f(cx)}" cy="${f(tips[2][1] - 9 * s)}" r="${f(5 * s)}" fill="url(#tg_${gem})"/>`;
    const arches = [1, 3].map((i) => `<path d="M${f(tips[i][0])} ${f(tips[i][1] + 8)}L${f(tips[i][0])} ${f(BT)}" stroke="#000" stroke-opacity=".25" stroke-width="2"/>`).join("");
    const shine = `<path d="M${f(L + w * 0.12)} ${f(BT - 4)}Q${f(L + w * 0.18)} ${f(T + h * 0.45)} ${f(L + w * 0.22)} ${f(T + h * 0.3)}" stroke="#fff" stroke-width="${f(3 * s)}" opacity=".45" fill="none" stroke-linecap="round"/>`;
    return `<g transform="rotate(${rot} ${cx} ${base})" filter="url(#drop)"><path d="${d}" fill="url(#tc_${metal})" stroke="#000" stroke-opacity=".45" stroke-width="1.2"/>${arches}${shine}${orbs}${topGem}${band}${pearls}${side}${main}</g>`;
  };
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="165" fill="url(#tcGlow)"/>
    <ellipse cx="200" cy="300" rx="140" ry="18" fill="#000" opacity=".5" filter="url(#blur8)"/>
    ${crown(120, 282, 120, 120, "plat", "sapphire", -14, 0.85)}
    ${crown(282, 282, 120, 120, "dark", "emerald", 14, 0.85)}
    <path d="M128 268Q200 300 272 268" stroke="url(#tc_goldH)" stroke-width="6" fill="none" opacity=".95"/>
    <path d="M128 268Q200 300 272 268" stroke="#fff" stroke-width="1.5" fill="none" opacity=".5" transform="translate(0 -2)"/>
    ${crown(200, 286, 150, 160, "gold", "ruby", 0, 1.1)}
    ${sparkle(108, 132, 7, 0.9)}${sparkle(300, 120, 6, 0.85)}${sparkle(214, 70, 9, 0.95)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 6. Full Spectrum
A["full-spectrum-70"] = () => {
  const st = stage({ inner: "#1a1d3a", mid: "#090a18", outer: "#020205", ray: "#ffffff", rayOp: 0.03, dust: "#ffffff", dustN: 50, seed: 66 });
  const C = ["#ff3b3b", "#ff8a1f", "#ffe23d", "#3ddc6e", "#2fb8ff", "#5b5bff", "#b04dff"];
  const defs =
    st.defs +
    lin("fsGlass", [[0, "#ffffff", 0.5], [0.35, "#cfe8ff", 0.16], [0.7, "#ffffff", 0.08], [1, "#e4d4ff", 0.35]], 0, 0, 1, 1) +
    lin("fsIri", [[0, "#ff7ad9", 0.45], [0.25, "#ffd36e", 0.35], [0.5, "#8affd1", 0.35], [0.75, "#7aa8ff", 0.4], [1, "#e47aff", 0.45]], 0, 0, 1, 0.4) +
    lin("fsSide", [[0, "#9fd8ff", 0.4], [1, "#3b2a7a", 0.5]], 0, 0, 1, 0) +
    lin("fsBeam", [[0, "#ffffff", 0], [0.35, "#ffffff", 0.85], [1, "#ffffff", 1]], 0, 0, 1, 0) +
    rad("fsFlare", [[0, "#ffffff"], [0.3, "#ffffff", 0.6], [1, "#ffffff", 0]]);
  const A0 = [200, 104], B0 = [104, 284], C0 = [296, 284];
  const off = [16, -12];
  const sh = (p) => [p[0] + off[0], p[1] + off[1]];
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const entry = [152, 196], exit = [252, 200];
  const fanEnd = 430, spread = 150;
  const fan = C.map((c, i) => {
    const y0 = 200 - spread / 2 + (i * spread) / C.length + 40, y1 = y0 + spread / C.length;
    return `<path d="M${pt(exit)}L${fanEnd} ${f(y0 - 30)}L${fanEnd} ${f(y1 - 30)}Z" fill="${c}"/>`;
  }).join("");
  const body = `
    ${st.svg}
    <g opacity=".55" filter="url(#blur8)">${fan}</g>
    <g opacity=".95">${fan}</g>
    <path d="M-10 236L${pt(entry)}L${entry[0]} ${entry[1] + 6}L-10 246Z" fill="url(#fsBeam)"/>
    <path d="M-10 236L${pt(entry)}L${entry[0]} ${entry[1] + 6}L-10 246Z" fill="#fff" opacity=".4" filter="url(#blur4)"/>
    <g filter="url(#drop)">
      <path d="M${pt(A0)}L${pt(sh(A0))}L${pt(sh(C0))}L${pt(C0)}Z" fill="url(#fsSide)" stroke="#ffffff" stroke-opacity=".6" stroke-width="1.2"/>
      <path d="M${pt(A0)}L${pt(B0)}L${pt(C0)}Z" fill="#0e1430" opacity=".55"/>
      <path d="M${pt(A0)}L${pt(B0)}L${pt(C0)}Z" fill="url(#fsGlass)" stroke="#ffffff" stroke-opacity=".9" stroke-width="2"/>
      <path d="M${pt(A0)}L${pt(B0)}L${pt(C0)}Z" fill="url(#fsIri)"/>
      <path d="M${pt(entry)}L${pt(exit)}" stroke="#fff" stroke-width="4" opacity=".9" filter="url(#blur2)"/>
      <path d="M${pt(entry)}L${pt(exit)}" stroke="#fff" stroke-width="1.5"/>
      <path d="M${pt(exit)}L${f(exit[0] + 22)} ${f(exit[1] + 8)}" stroke="url(#fsIri)" stroke-width="6" opacity=".8"/>
      <path d="M200 116L118 276" stroke="#fff" stroke-width="3" opacity=".55" stroke-linecap="round"/>
      <path d="M206 120L282 270" stroke="#fff" stroke-width="1.2" opacity=".5"/>
      <path d="M120 278L282 278" stroke="#fff" stroke-width="1.5" opacity=".4"/>
      <path d="M170 220L196 160L214 214Z" fill="#fff" opacity=".12"/>
    </g>
    <circle cx="${exit[0]}" cy="${exit[1]}" r="26" fill="url(#fsFlare)"/>
    <circle cx="${entry[0]}" cy="${entry[1]}" r="14" fill="url(#fsFlare)"/>
    ${sparkle(exit[0], exit[1], 20, 1)}${sparkle(200, 104, 10, 0.95)}${sparkle(296, 284, 6, 0.7)}${sparkle(104, 284, 5, 0.6)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 7. The Clutch
A.clutch = () => {
  const st = stage({ inner: "#4a0608", mid: "#1a0203", outer: "#050000", ray: "#ff6a3d", rayOp: 0.05, dust: "#ffae5c", dustN: 10, seed: 77 });
  const defs =
    st.defs +
    `<filter id="clFire" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.045" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="34"/><feGaussianBlur stdDeviation="1.4"/></filter>` +
    lin("clFlame", [[0, "#fff3b0"], [0.18, "#ffc23a"], [0.45, "#ff4b1f"], [0.8, "#b0001a", 0.85], [1, "#5a0010", 0]], 0, 1, 0, 0) +
    lin("clFlame2", [[0, "#ff9a3a"], [0.5, "#e01c22", 0.9], [1, "#6a0010", 0]], 0, 1, 0, 0) +
    lin("clBlack", [[0, "#000"], [0.2, "#2a2c31"], [0.42, "#8a8f99"], [0.5, "#1c1d21"], [0.75, "#45484f"], [1, "#000"]], 0, 0, 1, 0) +
    lin("clCap", [[0, "#5b5f68"], [0.3, "#0c0d10"], [0.6, "#24262c"], [1, "#000"]]) +
    lin("clGlass", [[0, "#ffffff", 0.32], [0.3, "#ffd2c4", 0.08], [0.75, "#ffffff", 0.05], [1, "#ffffff", 0.22]], 0, 0, 1, 0) +
    lin("clSand", [[0, "#ffe38a"], [0.5, "#ff8a2a"], [1, "#d1301a"]]) +
    rad("clGlow", [[0, "#ff5a2a", 0.7], [1, "#ff2a00", 0]]);
  const r = rng(9);
  let tongues = "";
  for (let i = 0; i < 12; i++) {
    const cx = 34 + i * 30 + (r() - 0.5) * 12, h = 150 + r() * 90 + Math.abs(cx - 200) * 0.95, w = 30 + r() * 20;
    tongues += `<path d="M${f(cx - w)} 372C${f(cx - w)} ${f(372 - h * 0.45)} ${f(cx - w * 0.2)} ${f(372 - h * 0.65)} ${f(cx + (r() - 0.5) * 20)} ${f(372 - h)}C${f(cx + w * 0.3)} ${f(372 - h * 0.6)} ${f(cx + w)} ${f(372 - h * 0.45)} ${f(cx + w)} 372Z" fill="url(#${i % 2 ? "clFlame" : "clFlame2"})" opacity="${f(0.75 + r() * 0.25)}"/>`;
  }
  let embers = "";
  for (let i = 0; i < 40; i++) {
    const x = 60 + r() * 280, y = 40 + r() * 300;
    embers += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.8 + r() * 2.2)}" fill="${r() > 0.4 ? "#ffb347" : "#fff1b0"}" opacity="${f(0.4 + r() * 0.6)}"/>`;
  }
  const bulb = "M150 96H250C250 150 214 174 204 196V204C214 226 250 250 250 304H150C150 250 186 226 196 204V196C186 174 150 150 150 96Z";
  const body = `
    ${st.svg}
    <circle cx="200" cy="240" r="170" fill="url(#clGlow)"/>
    <g filter="url(#clFire)">${tongues}</g>
    <g filter="url(#blur8)" opacity=".6">${tongues}</g>
    <g filter="url(#drop)">
      <path d="${bulb}" fill="#140405" opacity=".55"/>
      <path d="M163 108H237C232 140 214 160 202 170H198C186 160 168 140 163 108Z" fill="#000" opacity="0"/>
      <path d="M186 152H214C212 164 206 172 202 178H198C194 172 188 164 186 152Z" fill="url(#clSand)"/>
      <path d="M199 178H201V290H199Z" fill="#ffcf6a"/>
      <path d="M199 178H201V290H199Z" fill="#ff9a3a" filter="url(#blur2)"/>
      <path d="M156 296C164 262 186 248 200 246C214 248 236 262 244 296Z" fill="url(#clSand)"/>
      <path d="M176 270C186 258 196 254 200 254" stroke="#fff3b0" stroke-width="2" fill="none" opacity=".7"/>
      <path d="${bulb}" fill="url(#clGlass)" stroke="#ffb59a" stroke-opacity=".55" stroke-width="1.5"/>
      <path d="M160 108C162 140 178 162 190 178" stroke="#fff" stroke-width="3" opacity=".5" fill="none" stroke-linecap="round"/>
      <path d="M160 292C164 260 178 240 190 226" stroke="#fff" stroke-width="2.5" opacity=".35" fill="none" stroke-linecap="round"/>
      ${[132, 268].map((x) => `<rect x="${x - 6}" y="86" width="12" height="228" rx="5" fill="url(#clBlack)"/><rect x="${x - 3}" y="86" width="2" height="228" fill="#fff" opacity=".25"/>`).join("")}
      <rect x="196" y="86" width="8" height="228" rx="3" fill="url(#clBlack)" opacity=".0"/>
      <path d="M112 70Q112 60 124 60H276Q288 60 288 70V82Q288 92 276 92H124Q112 92 112 82Z" fill="url(#clCap)"/>
      <path d="M112 308Q112 298 124 298H276Q288 298 288 308V320Q288 330 276 330H124Q112 330 112 320Z" fill="url(#clCap)"/>
      <rect x="118" y="63" width="164" height="3" rx="1.5" fill="#ff8a5a" opacity=".55"/>
      <rect x="118" y="301" width="164" height="3" rx="1.5" fill="#ff8a5a" opacity=".65"/>
      <rect x="120" y="86" width="160" height="5" fill="#ff4b1f" opacity=".35" filter="url(#blur2)"/>
      ${[124, 200, 276].map((x) => `<circle cx="${x}" cy="76" r="3.5" fill="#3a3c42" stroke="#ff7a4a" stroke-opacity=".6"/><circle cx="${x}" cy="314" r="3.5" fill="#3a3c42" stroke="#ff7a4a" stroke-opacity=".6"/>`).join("")}
    </g>
    <g>${embers}</g>
    ${sparkle(132, 130, 5, 0.8, "#ffd38a")}${sparkle(286, 160, 4, 0.8, "#ffd38a")}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 8. The Marathoner
A.marathoner = () => {
  const st = stage({ inner: "#1b1406", mid: "#080603", outer: "#010101", ray: "#ffd98a", rayOp: 0.025, dust: "#ffffff", dustN: 90, seed: 88, cy: 150 });
  const defs =
    st.defs +
    lin("mrTrail", [[0, "#fff6d0", 0.95], [0.12, "#ffd25a", 0.85], [0.45, "#e8a21a", 0.45], [1, "#7a4a05", 0]], 1, 0, 0, 1) +
    lin("mrTrail2", [[0, "#ffffff", 0.9], [0.3, "#ffe08a", 0.4], [1, "#ffb020", 0]], 1, 0, 0, 1) +
    rad("mrHead", [[0, "#ffffff"], [0.18, "#fffbe6"], [0.4, "#ffd458", 0.85], [0.7, "#ff9d1a", 0.3], [1, "#ff8a00", 0]]) +
    rad("mrNeb", [[0, "#8a5a10", 0.35], [1, "#8a5a10", 0]]) +
    rad("mrNeb2", [[0, "#4a2a70", 0.3], [1, "#4a2a70", 0]]) +
    `<filter id="mrWisp" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="40"/><feGaussianBlur stdDeviation="3"/></filter>`;
  const H = [278, 128];
  const tail = (w, len, fill, op, bend = 0) => {
    const ex = H[0] - len * 0.78, ey = H[1] + len * 0.62;
    return `<path d="M${H[0] - w * 0.6} ${H[1] - w * 0.75}Q${f((H[0] + ex) / 2 - w + bend)} ${f((H[1] + ey) / 2 - w - bend)} ${f(ex)} ${f(ey)}Q${f((H[0] + ex) / 2 + w + bend)} ${f((H[1] + ey) / 2 + w - bend)} ${H[0] + w * 0.75} ${H[1] + w * 0.6}Z" fill="${fill}" opacity="${op}"/>`;
  };
  const r = rng(4);
  let sparks = "";
  for (let i = 0; i < 34; i++) {
    const t = r() * 0.9, ex = H[0] - 300 * t * 0.78, ey = H[1] + 300 * t * 0.62, sp = 12 + t * 45;
    sparks += `<circle cx="${f(ex + (r() - 0.5) * sp)}" cy="${f(ey + (r() - 0.5) * sp)}" r="${f(0.7 + r() * 2.4 * (1 - t))}" fill="${r() > 0.5 ? "#ffe08a" : "#ffffff"}" opacity="${f(0.9 - t * 0.7)}"/>`;
  }
  const body = `
    ${st.svg}
    <ellipse cx="130" cy="300" rx="160" ry="90" fill="url(#mrNeb)" filter="url(#mrWisp)"/>
    <ellipse cx="300" cy="320" rx="120" ry="70" fill="url(#mrNeb2)" filter="url(#mrWisp)"/>
    <circle cx="70" cy="80" r="1.6" fill="#fff"/>${sparkle(64, 96, 5, 0.8)}${sparkle(340, 260, 4, 0.7)}${sparkle(110, 190, 3, 0.6)}
    <g filter="url(#blur16)">${tail(62, 330, "url(#mrTrail)", 0.9)}</g>
    <g filter="url(#blur4)">${tail(40, 310, "url(#mrTrail)", 1, 12)}${tail(18, 260, "url(#mrTrail2)", 0.8, -10)}</g>
    ${tail(10, 230, "url(#mrTrail2)", 0.85, 6)}
    <path d="M${H[0]} ${H[1]}L${H[0] - 210} ${H[1] + 190}" stroke="#fff3c4" stroke-width="1" opacity=".5" filter="url(#blur2)"/>
    <path d="M${H[0] + 6} ${H[1] - 2}L${H[0] - 170} ${H[1] + 120}" stroke="#ffd36e" stroke-width="1" opacity=".45"/>
    <path d="M${H[0] - 4} ${H[1] + 8}L${H[0] - 120} ${H[1] + 190}" stroke="#ffd36e" stroke-width="1" opacity=".35"/>
    <g>${sparks}</g>
    <circle cx="${H[0]}" cy="${H[1]}" r="70" fill="url(#mrHead)" opacity=".55"/>
    <circle cx="${H[0]}" cy="${H[1]}" r="34" fill="url(#mrHead)"/>
    <circle cx="${H[0]}" cy="${H[1]}" r="11" fill="#fff"/>
    ${sparkle(H[0], H[1], 44, 0.9)}
    <g transform="rotate(45 ${H[0]} ${H[1]})">${sparkle(H[0], H[1], 22, 0.7)}</g>
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 9. The Anchor
A.anchor = () => {
  const st = stage({ inner: "#26364d", mid: "#0e1522", outer: "#03050a", ray: "#cfe3ff", rayOp: 0.045, dust: "#bfe0ff", dustN: 30, seed: 99, cy: 180 });
  const defs =
    st.defs +
    lin("anSilver", [[0, "#ffffff"], [0.2, "#e6ebf2"], [0.45, "#98a3b3"], [0.52, "#5d6676"], [0.6, "#c8d0db"], [0.85, "#f2f5f9"], [1, "#77818f"]], 0, 0, 1, 1) +
    lin("anSilverV", [[0, "#f8fafc"], [0.5, "#a9b3c1"], [1, "#4d5563"]]) +
    lin("anField", [[0, "#2d3442"], [0.5, "#151a23"], [1, "#07090d"]]) +
    lin("anStone", [[0, "#6b7585"], [0.4, "#3a414e"], [1, "#1a1e26"]]) +
    lin("anStoneL", [[0, "#9aa5b6"], [1, "#4a5260"]]) +
    rad("anLight", [[0, "#bfe6ff"], [0.5, "#5ab8ff", 0.8], [1, "#1e6fd0", 0]]) +
    rad("anGlow", [[0, "#8ccfff", 0.35], [1, "#8ccfff", 0]]);
  const shield = (inset) => {
    const L = 100 + inset, R = 300 - inset, T = 66 + inset, M = 200, B = 346 - inset * 1.25;
    return `M${L} ${T + 18}Q${L} ${T} ${L + 18} ${T}H${R - 18}Q${R} ${T} ${R} ${T + 18}V${f(200 - inset * 0.2)}C${R} ${f(268 - inset * 0.6)} ${f(258 - inset * 0.4)} ${f(318 - inset)} ${M} ${f(B)}C${f(142 + inset * 0.4)} ${f(318 - inset)} ${L} ${f(268 - inset * 0.6)} ${L} ${f(200 - inset * 0.2)}Z`;
  };
  const merlons = (x0, y, w, n, mw) => Array.from({ length: n }, (_, i) => `<rect x="${f(x0 + (i * (w - mw)) / (n - 1))}" y="${y - 9}" width="${mw}" height="10" fill="url(#anStoneL)"/>`).join("");
  const tower = (x, y, w, h) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#anStone)" stroke="#0a0c10" stroke-width="1"/>${merlons(x - 2, y, w + 4, 4, 7)}
     <rect x="${x + w / 2 - 4}" y="${y + 16}" width="8" height="14" rx="4" fill="url(#anLight)"/>
     <rect x="${x}" y="${y}" width="3" height="${h}" fill="#fff" opacity=".18"/>`;
  const rivets = [];
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const pts = [[110 + t * 180, 76]];
    rivets.push(...pts);
  }
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="168" fill="url(#anGlow)"/>
    <g filter="url(#drop)">
      <path d="${shield(0)}" fill="url(#anSilver)" stroke="#2c323c" stroke-width="2"/>
      <path d="${shield(10)}" fill="#20252e"/>
      <path d="${shield(14)}" fill="url(#anSilverV)"/>
      <path d="${shield(20)}" fill="url(#anField)"/>
      <g clip-path="url(#anClip)">
        <rect x="120" y="268" width="160" height="80" fill="#0c0f15"/>
        <path d="M120 262H280V300H120Z" fill="url(#anStone)"/>
        ${tower(128, 170, 34, 100)}${tower(238, 170, 34, 100)}
        <rect x="160" y="196" width="80" height="74" fill="url(#anStone)" stroke="#0a0c10"/>
        ${merlons(158, 196, 84, 6, 9)}
        ${tower(182, 132, 36, 70)}
        <path d="M183 270V236Q200 214 217 236V270Z" fill="#05070a" stroke="url(#anSilverV)" stroke-width="2.5"/>
        ${[0, 1, 2, 3].map((i) => `<rect x="${187 + i * 7.5}" y="234" width="2" height="36" fill="#7a8494" opacity=".7"/>`).join("")}
        <rect x="185" y="246" width="30" height="2" fill="#7a8494" opacity=".7"/>
        <path d="M183 236Q200 214 217 236" stroke="#9bd4ff" stroke-width="1.5" fill="none" opacity=".8" filter="url(#blur2)"/>
        ${[[170, 214], [230, 214], [200, 172]].map(([x, y]) => `<rect x="${x - 3}" y="${y}" width="6" height="10" rx="3" fill="url(#anLight)"/>`).join("")}
        ${[214, 236, 258].map((y) => `<path d="M160 ${y}H240" stroke="#0a0c10" stroke-width="1" opacity=".55"/>`).join("")}
        <path d="M200 112L204 124H196Z" fill="url(#anSilverV)"/>
        <rect x="199" y="104" width="2" height="22" fill="url(#anSilverV)"/>
        <path d="M201 104L216 109L201 114Z" fill="#9bd4ff" opacity=".9"/>
      </g>
      <path d="${shield(20)}" fill="none" stroke="#9bd4ff" stroke-opacity=".35" stroke-width="1.5"/>
      ${rivets.map(([x, y]) => `<circle cx="${f(x)}" cy="${y}" r="2.6" fill="url(#anSilverV)" stroke="#2c323c" stroke-width=".6"/>`).join("")}
      <path d="M108 92Q108 76 124 74H180" stroke="#fff" stroke-width="3" opacity=".7" fill="none" stroke-linecap="round"/>
      <path d="M106 210C108 260 140 300 176 326" stroke="#fff" stroke-width="2" opacity=".35" fill="none" stroke-linecap="round"/>
    </g>
    ${sparkle(122, 82, 8, 0.95)}${sparkle(286, 230, 4, 0.6)}
    ${st.top}`;
  return svgDoc(defs + `<clipPath id="anClip"><path d="${shield(20)}"/></clipPath>`, body);
};

// ------------------------------------------------------------------ 10. The Strategist
A.strategist = () => {
  const st = stage({ inner: "#2a1f0a", mid: "#0d0904", outer: "#010100", ray: "#ffe1a0", rayOp: 0.05, dust: "#ffd98a", dustN: 70, seed: 1010 });
  const defs =
    st.defs +
    lin("sgGold", [[0, "#fff6cc"], [0.3, "#f6cf5c"], [0.65, "#c48a17"], [1, "#5e3b03"]], 0, 0, 1, 1) +
    lin("sgGoldH", [[0, "#6d4404"], [0.35, "#ffe28a"], [0.5, "#fff6cc"], [0.65, "#e6b03a"], [1, "#6d4404"]], 0, 0, 1, 0) +
    lin("sgLight", [[0, "#fff8da"], [1, "#e8b440"]]) +
    lin("sgDark", [[0, "#b07a12"], [1, "#4a2e02"]]) +
    rad("sgEnamel", [[0, "#1b1712"], [0.8, "#0a0806"], [1, "#000"]]) +
    rad("sgStar", [[0, "#ffffff"], [0.2, "#fffbe8"], [0.45, "#ffe08a", 0.8], [1, "#ffb020", 0]]) +
    rad("sgHalo", [[0, "#ffd77a", 0.4], [1, "#ffd77a", 0]]);
  const ring = (r, w, fill) => `<circle cx="200" cy="200" r="${r}" fill="none" stroke="${fill}" stroke-width="${w}"/>`;
  const ticks = (r0, r1, n, w, color, skip = 0) =>
    Array.from({ length: n }, (_, i) => {
      if (skip && i % skip === 0) return "";
      const a = (i / n) * Math.PI * 2;
      return `<line x1="${f(200 + r0 * Math.cos(a))}" y1="${f(200 + r0 * Math.sin(a))}" x2="${f(200 + r1 * Math.cos(a))}" y2="${f(200 + r1 * Math.sin(a))}" stroke="${color}" stroke-width="${w}"/>`;
    }).join("");
  const point = (ang, len, half) => {
    const a = ((ang - 90) * Math.PI) / 180, p = a + Math.PI / 2;
    const tip = [200 + len * Math.cos(a), 200 + len * Math.sin(a)];
    const l = [200 + half * Math.cos(p), 200 + half * Math.sin(p)], rr = [200 - half * Math.cos(p), 200 - half * Math.sin(p)];
    return `<path d="M200 200L${f(l[0])} ${f(l[1])}L${f(tip[0])} ${f(tip[1])}Z" fill="url(#sgLight)" stroke="#4a2e02" stroke-width=".8"/><path d="M200 200L${f(rr[0])} ${f(rr[1])}L${f(tip[0])} ${f(tip[1])}Z" fill="url(#sgDark)" stroke="#4a2e02" stroke-width=".8"/>`;
  };
  const r = rng(12);
  let orbit = "";
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    orbit += `<circle cx="${f(200 + 158 * Math.cos(a))}" cy="${f(200 + 158 * Math.sin(a) * 0.36)}" r="${f(1.5 + r() * 2.5)}" fill="#ffe7a8"/>`;
  }
  const dots = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    return `<circle cx="${f(200 + 133 * Math.cos(a))}" cy="${f(200 + 133 * Math.sin(a))}" r="2.2" fill="url(#sgGold)"/>`;
  }).join("");
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="175" fill="url(#sgHalo)"/>
    <g transform="rotate(-18 200 200)" opacity=".75">
      <ellipse cx="200" cy="200" rx="166" ry="60" fill="none" stroke="#e8b440" stroke-width="1" opacity=".55"/>
      <g transform="translate(0 128) scale(1 .36)">${orbit}</g>
    </g>
    <g filter="url(#drop)">
      <circle cx="200" cy="200" r="150" fill="url(#sgGold)" stroke="#4a2e02" stroke-width="1.5"/>
      <circle cx="200" cy="200" r="141" fill="url(#sgEnamel)"/>
      ${ring(139, 1.5, "#e8b440")}
      ${ticks(124, 139, 72, 1, "#c79a3a")}
      ${ticks(118, 139, 8, 2.4, "#ffe08a")}
      ${ring(118, 1.2, "#c79a3a")}
      ${dots}
      ${ring(108, 4, "url(#sgGoldH)")}
      ${ring(100, 1, "#e8b440")}
      <g opacity=".6">${ticks(70, 100, 16, 0.8, "#8a6a2a")}</g>
      <circle cx="200" cy="200" r="70" fill="none" stroke="#c79a3a" stroke-width="1" stroke-dasharray="2 4"/>
      <g transform="rotate(22.5 200 200)">${[0, 90, 180, 270].map((a) => point(a, 78, 12)).join("")}</g>
      ${[0, 90, 180, 270].map((a) => point(a, 128, 20)).join("")}
      <path d="M68 150A140 140 0 0 1 170 62" stroke="#fff" stroke-width="3" opacity=".35" fill="none" stroke-linecap="round"/>
    </g>
    <circle cx="200" cy="200" r="46" fill="url(#sgStar)"/>
    <circle cx="200" cy="200" r="13" fill="#fff"/>
    ${sparkle(200, 200, 52, 0.95)}
    <g transform="rotate(45 200 200)">${sparkle(200, 200, 26, 0.75)}</g>
    ${sparkle(110, 96, 6, 0.85)}${sparkle(308, 292, 5, 0.7)}${sparkle(320, 110, 3.5, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ render
const exe = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find(existsSync);
if (!exe) throw new Error("Chrome or Edge is needed to render the artwork.");

const only = process.argv[2];
const tmp = mkdtempSync(join(tmpdir(), "elite-art-"));
const port = 9300 + Math.floor(Math.random() * 300);
const browser = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, "profile")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 80 && !target; i++) {
  await sleep(250);
  target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => null);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) waiting.get(d.id)?.(d.result ?? d.error);
};
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: SIZE, height: SIZE, deviceScaleFactor: 1, mobile: false });
mkdirSync(OUT, { recursive: true });
for (const [id, make] of Object.entries(A)) {
  if (only && only !== id) continue;
  const svg = make();
  const file = join(tmp, `${id}.html`);
  writeFileSync(file, `<!doctype html><html><body style="margin:0;background:#000">${svg}</body></html>`);
  writeFileSync(join(tmp, `${id}.svg`), svg);
  await send("Page.navigate", { url: pathToFileURL(file).href });
  await sleep(700);
  const shot = await send("Page.captureScreenshot", { format: "webp", quality: 88, clip: { x: 0, y: 0, width: SIZE, height: SIZE, scale: 1 } });
  writeFileSync(join(OUT, `${id}.webp`), Buffer.from(shot.data, "base64"));
  console.log("wrote", `${id}.webp`);
}
browser.kill();
process.exit(0);
