// Generates the ten part 8 accolade artworks (Dec 2026) as square WebP files in public/accolades/.
// Run:  node scripts/accolade-art-legends.mjs        (needs Google Chrome or Microsoft Edge installed)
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
const star = (cx, cy, R, r, n = 5, rot = -90) => {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180, rr = i % 2 ? r : R;
    d += `${i ? "L" : "M"}${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
  }
  return d + "Z";
};
const mirror = (g) => `${g}<g transform="translate(400 0) scale(-1 1)">${g}</g>`;

// ------------------------------------------------------------------ 1. Momentum Shift
A["momentum-shift"] = () => {
  const st = stage({ inner: "#1d4a6b", mid: "#0b1f33", outer: "#03070d", ray: "#ffd27a", rayOp: 0.05, dust: "#9fe8ff", dustN: 45, seed: 81 });
  const defs =
    st.defs +
    lin("msGold", [[0, "#fff4c2"], [0.35, "#ffd35a"], [0.7, "#c98a12"], [1, "#6b4204"]], 0, 0, 1, 1) +
    lin("msGoldD", [[0, "#d39a22"], [1, "#5a3604"]], 0, 0, 1, 1) +
    lin("msTrail", [[0, "#7ff3ff", 0], [0.6, "#7ff3ff", 0.55], [1, "#ffffff", 0.95]], 0, 1, 1, 0) +
    lin("msTrailG", [[0, "#ffb938", 0], [1, "#ffe08a", 0.8]], 0, 1, 1, 0) +
    rad("msCore", [[0, "#ffffff"], [0.3, "#b8f6ff"], [0.7, "#1fb6ff"], [1, "#04345a"]], 0.4, 0.35, 0.7) +
    rad("msGlow", [[0, "#7ff3ff", 0.9], [1, "#7ff3ff", 0]]);
  // One wing: seven metal feathers fanned from the shoulder, each with a rib and a rivet.
  let wing = "";
  for (let i = 0; i < 7; i++) {
    const a = -2 - i * 9.5, len = 172 - i * 9, w = 17 - i * 0.7;
    wing += `<g transform="translate(184 214) rotate(${180 - a})">
      <path d="M0 ${-w * 0.5}L${len * 0.82} ${-w}Q${len} 0 ${len * 0.82} ${w}L0 ${w * 0.5}Z" fill="url(#${i % 2 ? "msGoldD" : "msGold"})" stroke="#3d2502" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M6 0L${len * 0.86} 0" stroke="#fff3c4" stroke-width="1.3" opacity=".7"/>
      <path d="M8 ${-w * 0.42}L${len * 0.8} ${-w * 0.86}" stroke="#fff" stroke-width="1" opacity=".35"/>
      <circle cx="${len * 0.22}" cy="0" r="2.4" fill="#3d2502"/><circle cx="${len * 0.22 - 0.6}" cy="-0.6" r="1" fill="#fff4c2"/>
    </g>`;
  }
  let trail = "";
  const r = rng(9);
  for (let i = 0; i < 14; i++) {
    const x = 70 + r() * 260, y = 250 + r() * 60, len = 70 + r() * 110;
    trail += `<rect x="${f(x)}" y="${f(y)}" width="${f(len)}" height="${f(1.6 + r() * 2.6)}" rx="1.5" transform="rotate(-28 ${f(x)} ${f(y)})" fill="url(#${i % 3 ? "msTrail" : "msTrailG"})" opacity="${f(0.4 + r() * 0.5)}"/>`;
  }
  const body = `
    ${st.svg}
    <g filter="url(#blur2)">${trail}</g>
    <path d="M70 360Q170 300 200 236" stroke="#7ff3ff" stroke-width="16" fill="none" opacity=".25" filter="url(#blur8)" stroke-linecap="round"/>
    <path d="M86 352Q172 300 200 240" stroke="#e6fdff" stroke-width="3" fill="none" opacity=".8" filter="url(#blur2)" stroke-linecap="round"/>
    <circle cx="200" cy="206" r="120" fill="url(#msGlow)" opacity=".35"/>
    <g filter="url(#drop)">${mirror(wing)}
      <path d="${gearPath(200, 212, 40, 33, 12, 0.5)}" fill="url(#msGold)" stroke="#3d2502" stroke-width="1.5"/>
      <circle cx="200" cy="212" r="27" fill="#0b1f33" stroke="#ffe08a" stroke-width="2"/>
      <circle cx="200" cy="212" r="20" fill="url(#msCore)"/>
      <circle cx="194" cy="205" r="5" fill="#fff" opacity=".85"/>
    </g>
    ${sparkle(200, 212, 34, 0.9)}
    ${sparkle(96, 120, 5, 0.8, "#9fe8ff")}${sparkle(312, 100, 6, 0.85, "#ffe08a")}${sparkle(330, 300, 3.5, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 2. Dawn Patrol
A["dawn-patrol"] = () => {
  const st = stage({ inner: "#6b4a10", mid: "#1c1305", outer: "#000000", ray: "#ffd36e", rayOp: 0.09, rays: 36, dust: "#ffd36e", dustN: 30, seed: 82, cy: 262 });
  const defs =
    st.defs +
    rad("dpSun", [[0, "#ffffff"], [0.25, "#fff1b8"], [0.6, "#ffc23a"], [1, "#b96a00"]], 0.5, 0.75, 0.65) +
    rad("dpHalo", [[0, "#ffd36e", 0.75], [1, "#ffb000", 0]]) +
    lin("dpSteel", [[0, "#ffffff"], [0.3, "#d9dde4"], [0.6, "#8a919c"], [1, "#2d3138"]], 0, 0, 1, 1) +
    lin("dpSteelD", [[0, "#9aa1ac"], [1, "#1b1e23"]], 0, 0, 0, 1) +
    lin("dpGold", [[0, "#fff4c2"], [0.5, "#f2c75c"], [1, "#7a5310"]], 0, 0, 1, 1) +
    lin("dpGround", [[0, "#000", 0.2], [1, "#000", 1]]);
  // Half an eagle (left side), mirrored: a broad wing of long primary feathers raised in a V.
  let feathers = "";
  for (let i = 0; i < 7; i++) {
    const x0 = 190 - i * 2, y0 = 196 + i * 3;
    const tx = 54 + i * 6 - i * i * 0.5, ty = 92 + i * 24;
    feathers += `<path d="M${x0} ${y0}L${tx} ${ty}Q${tx - 6} ${ty + 14} ${tx + 10} ${ty + 16}L${x0 - 4} ${y0 + 22}Z" fill="url(#${i % 2 ? "dpSteelD" : "dpSteel"})" stroke="#0e0f12" stroke-width="1.3" stroke-linejoin="round"/>`;
  }
  const half = `
    ${feathers}
    <path d="M196 196Q150 170 116 150Q150 200 192 228Z" fill="url(#dpSteel)" stroke="#0e0f12" stroke-width="1.3"/>
    <path d="M200 226L184 286L200 306Z" fill="url(#dpSteelD)" stroke="#0e0f12" stroke-width="1.2"/>
    <path d="M200 296L172 330L186 334L200 316Z" fill="url(#dpSteel)" stroke="#0e0f12" stroke-width="1.2"/>`;
  const body = `
    ${st.svg}
    <circle cx="200" cy="262" r="170" fill="url(#dpHalo)" opacity=".7"/>
    <circle cx="200" cy="262" r="96" fill="url(#dpSun)"/>
    <rect x="0" y="262" width="400" height="138" fill="url(#dpGround)"/>
    <path d="M0 262H400" stroke="#ffe7a3" stroke-width="2" opacity=".85"/>
    ${[276, 292, 312, 338].map((y, i) => `<path d="M${40 + i * 30} ${y}H${360 - i * 30}" stroke="#ffc23a" stroke-width="${2 - i * 0.4}" opacity="${0.5 - i * 0.1}"/>`).join("")}
    <g filter="url(#drop)">
      ${mirror(half)}
      <path d="M200 150Q216 152 220 172Q222 196 212 230Q200 244 188 230Q178 196 180 172Q184 152 200 150Z" fill="url(#dpSteel)" stroke="#0e0f12" stroke-width="1.5"/>
      <path d="M188 160Q200 132 214 152Q222 160 226 168L214 172Q206 168 200 170Z" fill="#f4f5f8" stroke="#0e0f12" stroke-width="1.3"/>
      <path d="M214 156Q234 158 240 170Q230 168 222 176Z" fill="url(#dpGold)" stroke="#5a3d0a" stroke-width="1.2"/>
      <circle cx="207" cy="158" r="2.6" fill="#ffb000"/><circle cx="207" cy="158" r="1.1" fill="#000"/>
      <path d="M190 182Q200 178 210 182M188 196Q200 192 212 196M190 210Q200 206 210 210" stroke="#0e0f12" stroke-width="1" fill="none" opacity=".6"/>
    </g>
    ${sparkle(200, 170, 0, 0)}
    ${sparkle(84, 92, 5, 0.8, "#ffe7a3")}${sparkle(320, 70, 6, 0.85, "#ffe7a3")}${sparkle(344, 210, 3.5, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 3. Midnight Oil
A["midnight-oil"] = () => {
  const st = stage({ inner: "#4a0a14", mid: "#1a0308", outer: "#030001", ray: "#ff5a6e", rayOp: 0.035, dust: "#ffd0d6", dustN: 60, seed: 83, cy: 180 });
  const defs =
    st.defs +
    lin("moSilver", [[0, "#ffffff"], [0.35, "#d6dbe3"], [0.7, "#7c8491"], [1, "#2a2e35"]], 0, 0, 1, 1) +
    lin("moSilverD", [[0, "#a3aab5"], [1, "#24272d"]], 0, 0, 0, 1) +
    rad("moEye", [[0, "#ffffff"], [0.2, "#ffb3bd"], [0.55, "#ff1f3d"], [1, "#4a0010"]], 0.45, 0.4, 0.6) +
    rad("moEyeGlow", [[0, "#ff2d4b", 0.9], [1, "#ff2d4b", 0]]) +
    rad("moMoon", [[0, "#fff"], [0.7, "#e8ecf3"], [1, "#9aa3b2"]], 0.4, 0.4, 0.7) +
    lin("moBranch", [[0, "#1a0a0c"], [0.5, "#4a1a20"], [1, "#120607"]], 0, 0, 0, 1);
  let scallops = "";
  for (let row = 0; row < 4; row++) for (let k = 0; k < 5 - (row % 2); k++) {
    const x = 166 + k * 17 + (row % 2) * 8.5, y = 236 + row * 16;
    scallops += `<path d="M${x - 8} ${y}Q${x} ${y + 14} ${x + 8} ${y}" fill="none" stroke="#2a2e35" stroke-width="1.6" opacity=".7"/>`;
  }
  const eye = (cx) => `<circle cx="${cx}" cy="196" r="34" fill="url(#moEyeGlow)" opacity=".55"/>
    <circle cx="${cx}" cy="196" r="25" fill="url(#moSilver)" stroke="#16181c" stroke-width="2"/>
    <circle cx="${cx}" cy="196" r="18" fill="url(#moEye)" stroke="#2a0006" stroke-width="1.5"/>
    <ellipse cx="${cx}" cy="196" rx="4.5" ry="9" fill="#120002"/>
    <circle cx="${cx - 6}" cy="189" r="3.6" fill="#fff" opacity=".9"/>`;
  const body = `
    ${st.svg}
    <circle cx="300" cy="96" r="44" fill="#fff" opacity=".18" filter="url(#blur16)"/>
    <path d="M318 62A40 40 0 1 0 330 128A32 32 0 1 1 318 62Z" fill="url(#moMoon)"/>
    <path d="M40 322Q200 296 372 330L372 346Q200 314 40 340Z" fill="url(#moBranch)" stroke="#000" stroke-width="1"/>
    <g filter="url(#drop)">
      <path d="M200 142Q262 142 270 210Q276 276 236 316Q200 332 164 316Q124 276 130 210Q138 142 200 142Z" fill="url(#moSilver)" stroke="#16181c" stroke-width="2"/>
      <path d="M134 214Q118 260 148 310Q156 280 160 246Z" fill="url(#moSilverD)" stroke="#16181c" stroke-width="1.5"/>
      <path d="M266 214Q282 260 252 310Q244 280 240 246Z" fill="url(#moSilverD)" stroke="#16181c" stroke-width="1.5"/>
      <path d="M146 160L132 112L176 146Z" fill="url(#moSilver)" stroke="#16181c" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M254 160L268 112L224 146Z" fill="url(#moSilver)" stroke="#16181c" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M150 176Q200 150 250 176Q240 230 200 236Q160 230 150 176Z" fill="#c9ced8" opacity=".55"/>
      ${scallops}
      ${eye(171)}${eye(229)}
      <path d="M200 214L192 226L200 244L208 226Z" fill="#8a0016" stroke="#2a0006" stroke-width="1.2"/>
      <path d="M170 318L162 330M180 320L176 334M220 320L224 334M230 318L238 330" stroke="#8a0016" stroke-width="4" stroke-linecap="round"/>
      <path d="M150 170Q170 150 196 158" stroke="#fff" stroke-width="2.4" fill="none" opacity=".55" stroke-linecap="round"/>
    </g>
    ${sparkle(76, 80, 5, 0.85)}${sparkle(110, 140, 3, 0.6)}${sparkle(352, 196, 4, 0.7, "#ffd0d6")}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 4. The Bridge
A["the-bridge"] = () => {
  const st = stage({ inner: "#2c2450", mid: "#100c22", outer: "#030208", ray: "#ffe08a", rayOp: 0.045, dust: "#fff1c2", dustN: 45, seed: 84, cy: 170 });
  const hues = [["#7ff3ff", "#0a8fb8"], ["#b28cff", "#4a1fb8"], ["#ff8ad8", "#b81f86"], ["#8affc0", "#0f9a5a"], ["#ffd36e", "#b87a0a"]];
  const xs = [76, 138, 200, 262, 324], hs = [120, 150, 176, 150, 120];
  let defs = st.defs +
    lin("brGold", [[0, "#fff4c2"], [0.4, "#ffd35a"], [0.75, "#c98a12"], [1, "#6b4204"]], 0, 0, 0, 1) +
    lin("brGoldS", [[0, "#7a4d06"], [0.5, "#ffe08a"], [1, "#7a4d06"]], 0, 0, 1, 0) +
    lin("brWater", [[0, "#1a1440", 0.9], [1, "#000", 1]]);
  hues.forEach(([l, d], i) => {
    defs += lin(`brC${i}`, [[0, "#ffffff", 0.95], [0.25, l], [0.8, d], [1, "#0a0618"]], 0, 0, 1, 1) + rad(`brG${i}`, [[0, l, 0.95], [1, l, 0]]);
  });
  const base = 316;
  let pillars = "", glows = "";
  xs.forEach((x, i) => {
    const top = base - hs[i], w = 15;
    glows += `<circle cx="${x}" cy="${top}" r="34" fill="url(#brG${i})"/>`;
    pillars += `<path d="M${x - w} ${base}L${x - w} ${top + 12}L${x} ${top - 12}L${x + w} ${top + 12}L${x + w} ${base}Z" fill="url(#brC${i})" stroke="#0a0618" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M${x} ${top - 12}L${x} ${base}" stroke="#fff" stroke-width="1" opacity=".45"/>
      <path d="M${x - w + 3} ${top + 14}L${x - w + 3} ${base - 4}" stroke="#fff" stroke-width="2" opacity=".35"/>
      ${sparkle(x, top - 12, 11, 0.95)}`;
  });
  // A golden arch through the pillar tops, with a deck and hangers.
  const arch = "M60 236Q200 70 340 236";
  let hangers = "";
  for (let k = 1; k < 16; k++) {
    const t = k / 16, x = 60 + 280 * t, y = (1 - t) * (1 - t) * 236 + 2 * (1 - t) * t * 70 + t * t * 236;
    hangers += `<path d="M${f(x)} ${f(y + 4)}L${f(x)} 246" stroke="#e8b440" stroke-width="1.4" opacity=".8"/>`;
  }
  const body = `
    ${st.svg}
    <rect x="0" y="${base}" width="400" height="${400 - base}" fill="url(#brWater)"/>
    ${glows}
    <g filter="url(#drop)">
      ${pillars}
      ${hangers}
      <path d="${arch}" stroke="#4a2e02" stroke-width="13" fill="none" stroke-linecap="round"/>
      <path d="${arch}" stroke="url(#brGold)" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M66 230Q200 78 334 230" stroke="#fff6cf" stroke-width="1.6" fill="none" opacity=".75"/>
      <rect x="40" y="244" width="320" height="12" rx="4" fill="url(#brGoldS)" stroke="#4a2e02" stroke-width="1.3"/>
      <rect x="40" y="244" width="320" height="3" rx="1.5" fill="#fff" opacity=".5"/>
    </g>
    <g opacity=".35" transform="translate(0 ${2 * base}) scale(1 -1)" filter="url(#blur4)">${pillars}</g>
    ${sparkle(200, 152, 18, 0.9)}${sparkle(100, 80, 5, 0.8, "#fff1c2")}${sparkle(310, 70, 4, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 5. The Timekeeper
A.timekeeper = () => {
  const st = stage({ inner: "#173a6b", mid: "#081a33", outer: "#02060d", ray: "#bfe0ff", rayOp: 0.05, dust: "#9fd2ff", dustN: 45, seed: 85 });
  const defs =
    st.defs +
    lin("tkSilver", [[0, "#ffffff"], [0.3, "#dfe5ee"], [0.65, "#8d97a6"], [1, "#30363f"]], 0, 0, 1, 1) +
    lin("tkSilverH", [[0, "#5c6470"], [0.45, "#ffffff"], [0.6, "#c9d0da"], [1, "#4a515c"]], 0, 0, 1, 0) +
    lin("tkGlass", [[0, "#cfe8ff", 0.35], [0.5, "#ffffff", 0.08], [1, "#9fd2ff", 0.3]], 0, 0, 1, 0) +
    lin("tkSand", [[0, "#bfe9ff"], [0.5, "#3aa0ff"], [1, "#0b4fae"]], 0, 0, 0, 1) +
    rad("tkGlow", [[0, "#3aa0ff", 0.8], [1, "#3aa0ff", 0]]) +
    lin("tkGear", [[0, "#7f8a9a"], [1, "#2a3038"]], 0, 0, 1, 1);
  const bulbTop = "M156 96Q156 168 194 196L194 204Q156 230 156 304";
  const glass = `M156 96H244Q244 168 206 196L206 204Q244 230 244 304H156Q156 230 194 204L194 196Q156 168 156 96Z`;
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="150" fill="url(#tkGlow)" opacity=".4"/>
    <g opacity=".55">
      <path d="${gearPath(110, 150, 52, 44, 14, 0.5, 14)}" fill="url(#tkGear)" fill-rule="evenodd"/>
      <path d="${gearPath(298, 262, 60, 51, 16, 0.5, 16)}" fill="url(#tkGear)" fill-rule="evenodd"/>
      <path d="${gearPath(304, 118, 30, 24, 10, 0.5, 8)}" fill="url(#tkGear)" fill-rule="evenodd"/>
    </g>
    <g filter="url(#drop)">
      <path d="${glass}" fill="#06142a" opacity=".55"/>
      <path d="M170 104H230Q228 150 206 176Q200 180 194 176Q172 150 170 104Z" fill="none"/>
      <path d="M176 150Q200 162 224 150Q218 176 204 190L196 190Q182 176 176 150Z" fill="url(#tkSand)"/>
      <rect x="198.5" y="192" width="3" height="80" fill="#7fcaff"/>
      <rect x="198.5" y="192" width="3" height="80" fill="#bfe9ff" filter="url(#blur2)"/>
      <path d="M162 298Q170 262 200 254Q230 262 238 298Z" fill="url(#tkSand)"/>
      <path d="${glass}" fill="url(#tkGlass)" stroke="#bfe0ff" stroke-width="2" opacity=".95"/>
      <path d="${bulbTop}" stroke="#fff" stroke-width="2.4" fill="none" opacity=".45" transform="translate(8 0) scale(.96 1)"/>
      ${[[132, 76], [132, 304]].map(([x, y]) => `<rect x="${x}" y="${y}" width="136" height="20" rx="5" fill="url(#tkSilverH)" stroke="#1f242b" stroke-width="1.5"/><rect x="${x + 6}" y="${y + 3}" width="124" height="3" rx="1.5" fill="#fff" opacity=".6"/>`).join("")}
      ${[[124, 64], [124, 324]].map(([x, y]) => `<rect x="${x}" y="${y}" width="152" height="12" rx="4" fill="url(#tkSilver)" stroke="#1f242b" stroke-width="1.3"/>`).join("")}
      ${[140, 254].map((x) => `<rect x="${x}" y="96" width="9" height="208" rx="3" fill="url(#tkSilverH)" stroke="#1f242b" stroke-width="1.2"/>${[130, 200, 270].map((y) => `<circle cx="${x + 4.5}" cy="${y}" r="6" fill="url(#tkSilver)" stroke="#1f242b" stroke-width="1"/>`).join("")}`).join("")}
      ${[150, 200, 250].map((x) => `<circle cx="${x}" cy="86" r="3" fill="#3aa0ff"/><circle cx="${x}" cy="314" r="3" fill="#3aa0ff"/>`).join("")}
    </g>
    ${sparkle(200, 196, 14, 0.9, "#e6f6ff")}${sparkle(92, 300, 5, 0.75, "#9fd2ff")}${sparkle(320, 70, 5, 0.8)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 6. The Return
A["the-return"] = () => {
  const st = stage({ inner: "#3a1a05", mid: "#140802", outer: "#020100", ray: "#ffc04a", rayOp: 0.06, rays: 32, dust: "#ffc04a", dustN: 55, seed: 86, cy: 150 });
  const defs =
    st.defs +
    rad("rtCorona", [[0, "#000", 0], [0.6, "#000", 0], [0.66, "#fff7d6", 1], [0.72, "#ffc94a", 0.85], [0.85, "#ff8a00", 0.35], [1, "#ff5a00", 0]]) +
    lin("rtGold", [[0, "#fff4c2"], [0.35, "#ffd35a"], [0.7, "#e07a10"], [1, "#7a2a02"]], 0, 0, 1, 1) +
    lin("rtGoldD", [[0, "#ffb938"], [1, "#6b1e02"]], 0, 0, 0, 1) +
    lin("rtFlame", [[0, "#fff6cf", 0.95], [0.4, "#ffb938", 0.8], [1, "#ff3a00", 0]], 0, 0, 0, 1);
  // Half a phoenix: wings swept up, each feather a flame-tipped blade.
  let feathers = "";
  for (let i = 0; i < 8; i++) {
    const a = -100 + i * 12, len = 150 - i * 9;
    feathers += `<g transform="translate(192 222) rotate(${a - 90})">
      <path d="M0 -7Q${len * 0.6} -16 ${len} -2Q${len * 0.6} 10 0 7Z" fill="url(#${i % 2 ? "rtGoldD" : "rtGold"})" stroke="#4a1402" stroke-width="1.2"/>
      <path d="M4 0Q${len * 0.6} -5 ${len - 6} -2" stroke="#fff6cf" stroke-width="1" fill="none" opacity=".6"/>
    </g>`;
  }
  let tail = "";
  for (let i = 0; i < 5; i++) {
    const dx = (i - 2) * 16;
    tail += `<path d="M200 250Q${200 + dx * 0.6} 300 ${200 + dx * 2.2} ${352 + Math.abs(dx) * 0.4}Q${200 + dx} 310 ${200 + dx * 0.25} 252Z" fill="url(#rtFlame)" opacity=".9"/>`;
  }
  const body = `
    ${st.svg}
    <circle cx="200" cy="150" r="128" fill="url(#rtCorona)"/>
    <circle cx="200" cy="150" r="78" fill="#050200"/>
    <circle cx="200" cy="150" r="78" fill="none" stroke="#fff7d6" stroke-width="2.5" opacity=".9"/>
    <path d="M140 108A78 78 0 0 1 196 72" stroke="#fff" stroke-width="5" opacity=".9" fill="none" stroke-linecap="round" filter="url(#blur2)"/>
    <g filter="url(#blur4)">${tail}</g>
    <g filter="url(#drop)">
      ${tail}
      ${mirror(feathers)}
      <path d="M200 160Q218 168 216 200Q214 236 200 262Q186 236 184 200Q182 168 200 160Z" fill="url(#rtGold)" stroke="#4a1402" stroke-width="1.5"/>
      <path d="M200 132Q214 134 214 150Q210 162 200 166Q190 162 186 150Q186 134 200 132Z" fill="url(#rtGold)" stroke="#4a1402" stroke-width="1.4"/>
      <path d="M200 130Q206 112 220 104Q210 118 212 132ZM200 130Q194 112 180 104Q190 118 188 132Z" fill="url(#rtGold)" stroke="#4a1402" stroke-width="1"/>
      <path d="M200 150L194 160L206 160Z" fill="#4a1402"/>
      <circle cx="194" cy="146" r="2" fill="#fff6cf"/><circle cx="206" cy="146" r="2" fill="#fff6cf"/>
    </g>
    ${sparkle(200, 150, 0, 0)}
    ${sparkle(86, 290, 5, 0.8, "#ffc04a")}${sparkle(318, 300, 6, 0.85, "#ffe08a")}${sparkle(332, 66, 3.5, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 7. The Equalizer
A.equalizer = () => {
  const st = stage({ inner: "#3b3f52", mid: "#14161f", outer: "#040508", ray: "#e8f0ff", rayOp: 0.05, dust: "#d8e2ff", dustN: 40, seed: 87, cy: 150 });
  const defs =
    st.defs +
    lin("eqPlat", [[0, "#ffffff"], [0.3, "#e9edf3"], [0.65, "#9aa3b2"], [1, "#3a404b"]], 0, 0, 1, 1) +
    lin("eqPlatH", [[0, "#5a616d"], [0.45, "#ffffff"], [0.6, "#d4dae3"], [1, "#4a505b"]], 0, 0, 1, 0) +
    rad("eqGemV", [[0, "#ffffff"], [0.3, "#d3b8ff"], [0.7, "#7a3cff"], [1, "#2a0a6b"]], 0.38, 0.32, 0.7) +
    rad("eqGemC", [[0, "#ffffff"], [0.3, "#b8fbff"], [0.7, "#1fc8e0"], [1, "#04506b"]], 0.38, 0.32, 0.7) +
    rad("eqGlowV", [[0, "#a77bff", 0.9], [1, "#a77bff", 0]]) +
    rad("eqGlowC", [[0, "#6ff0ff", 0.9], [1, "#6ff0ff", 0]]);
  const gem = (cx, cy, g, k = 1) => `<g transform="translate(${cx} ${cy}) scale(${k})"><path d="M-16 0L-9 -11H9L16 0L0 18Z" fill="url(#${g})" stroke="#16181f" stroke-width="1.2"/>
    <path d="M-16 0H16M-9 -11L-4 0L0 18L4 0L9 -11" stroke="#fff" stroke-width=".8" fill="none" opacity=".55"/></g>`;
  const pan = (cx, g, glow) => `
    <path d="M${cx} 126L${cx - 42} 236M${cx} 126L${cx + 42} 236" stroke="url(#eqPlatH)" stroke-width="2"/>
    <circle cx="${cx}" cy="206" r="44" fill="url(#${glow})" opacity=".55"/>
    ${gem(cx - 14, 222, g)}${gem(cx + 14, 222, g)}${gem(cx, 210, g)}
    <path d="M${cx - 54} 236Q${cx} 270 ${cx + 54} 236Z" fill="url(#eqPlat)" stroke="#1d2027" stroke-width="1.6"/>
    <path d="M${cx - 50} 238Q${cx} 252 ${cx + 50} 238" stroke="#fff" stroke-width="1.5" fill="none" opacity=".6"/>`;
  const body = `
    ${st.svg}
    <circle cx="200" cy="170" r="150" fill="#cfd8ff" opacity=".07" filter="url(#blur16)"/>
    <g filter="url(#drop)">
      <path d="M150 348H250L236 326H164Z" fill="url(#eqPlat)" stroke="#1d2027" stroke-width="1.6"/>
      <rect x="140" y="346" width="120" height="10" rx="3" fill="url(#eqPlatH)" stroke="#1d2027" stroke-width="1.2"/>
      <rect x="193" y="118" width="14" height="210" rx="4" fill="url(#eqPlatH)" stroke="#1d2027" stroke-width="1.4"/>
      ${[160, 220, 280].map((y) => `<rect x="189" y="${y}" width="22" height="7" rx="2.5" fill="url(#eqPlat)" stroke="#1d2027" stroke-width="1"/>`).join("")}
      <rect x="84" y="114" width="232" height="11" rx="5" fill="url(#eqPlatH)" stroke="#1d2027" stroke-width="1.5"/>
      <rect x="88" y="115" width="224" height="3" rx="1.5" fill="#fff" opacity=".7"/>
      ${pan(100, "eqGemV", "eqGlowV")}${pan(300, "eqGemC", "eqGlowC")}
      <circle cx="200" cy="112" r="17" fill="url(#eqPlat)" stroke="#1d2027" stroke-width="1.6"/>
      ${gem(200, 109, "eqGemV", 0.55)}
      <path d="M200 70L210 92H190Z" fill="url(#eqPlat)" stroke="#1d2027" stroke-width="1.3"/>
    </g>
    ${sparkle(200, 70, 12, 0.9)}${sparkle(100, 200, 7, 0.8, "#e6dbff")}${sparkle(300, 200, 7, 0.8, "#dffcff")}
    ${sparkle(70, 90, 4, 0.7)}${sparkle(334, 300, 4, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 8. The Unbroken Chain
A["unbroken-chain"] = () => {
  const st = stage({ inner: "#4a3510", mid: "#1a1205", outer: "#040301", ray: "#ffe08a", rayOp: 0.06, rays: 28, dust: "#ffe08a", dustN: 50, seed: 88 });
  const defs =
    st.defs +
    lin("ucGold", [[0, "#fff4c2"], [0.35, "#ffd35a"], [0.7, "#c98a12"], [1, "#6b4204"]], 0, 0, 1, 1) +
    lin("ucLink", [[0, "#7a4d06"], [0.45, "#ffe8a0"], [0.6, "#e0a830"], [1, "#5a3604"]], 0, 0, 1, 1) +
    rad("ucStarGlow", [[0, "#fff1b8", 0.95], [1, "#ffb938", 0]]) +
    rad("ucCore", [[0, "#ffffff"], [0.4, "#fff1b8", 0.9], [1, "#ffc94a", 0]]);
  const R = 118, pts = [];
  for (let i = 0; i < 7; i++) {
    const a = ((-90 + (i * 360) / 7) * Math.PI) / 180;
    pts.push([200 + R * Math.cos(a), 206 + R * Math.sin(a), (a * 180) / Math.PI]);
  }
  let links = "";
  for (let i = 0; i < 7; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % 7];
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    for (const t of [0.35, 0.65]) {
      const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t, flat = t === 0.35;
      links += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">
        <rect x="-15" y="${flat ? -7 : -4}" width="30" height="${flat ? 14 : 8}" rx="${flat ? 7 : 4}" fill="none" stroke="#3d2502" stroke-width="7"/>
        <rect x="-15" y="${flat ? -7 : -4}" width="30" height="${flat ? 14 : 8}" rx="${flat ? 7 : 4}" fill="none" stroke="url(#ucLink)" stroke-width="4.4"/>
      </g>`;
    }
  }
  const stars = pts.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="34" fill="url(#ucStarGlow)" opacity=".7"/>
    <path d="${star(x, y, 25, 10.5)}" fill="url(#ucGold)" stroke="#3d2502" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="${star(x, y, 13, 5.5)}" fill="#fff6cf" opacity=".55"/>`).join("");
  const body = `
    ${st.svg}
    <circle cx="200" cy="206" r="64" fill="url(#ucCore)" opacity=".55"/>
    <g filter="url(#drop)">${links}${stars}</g>
    ${pts.map(([x, y]) => sparkle(f(x), f(y - 2), 9, 0.85)).join("")}
    ${sparkle(200, 206, 26, 0.9)}${sparkle(64, 70, 4, 0.7)}${sparkle(346, 340, 4, 0.7)}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 9. The Final Blow
A["final-blow"] = () => {
  const st = stage({ inner: "#5a0612", mid: "#1c0206", outer: "#030001", ray: "#ff4258", rayOp: 0.05, dust: "#ff8a98", dustN: 35, seed: 89, cy: 190 });
  const defs =
    st.defs +
    lin("fbLacq", [[0, "#5a5f6a"], [0.25, "#1c1e24"], [0.7, "#0a0b0e"], [1, "#000"]], 0, 0, 1, 1) +
    lin("fbRed", [[0, "#ff5a6e"], [0.35, "#c0142c"], [0.75, "#6e0614"], [1, "#2a0207"]], 0, 0, 0, 1) +
    lin("fbPlat", [[0, "#ffffff"], [0.3, "#eef1f6"], [0.65, "#a3acb9"], [1, "#4a515c"]], 0, 0, 1, 1) +
    lin("fbSlash", [[0, "#ffffff", 0], [0.5, "#ffffff", 0.95], [1, "#ff4258", 0]], 0, 0, 1, 1) +
    rad("fbGlow", [[0, "#ff2d4b", 0.75], [1, "#ff2d4b", 0]]);
  // Neck guard: four overlapping lacquered plates laced in crimson.
  let guard = "";
  for (let i = 3; i >= 0; i--) {
    const y = 214 + i * 22, w = 120 + i * 16;
    guard += `<path d="M${200 - w} ${y}Q200 ${y - 34} ${200 + w} ${y}L${200 + w + 6} ${y + 24}Q200 ${y - 8} ${200 - w - 6} ${y + 24}Z" fill="url(#fbLacq)" stroke="#000" stroke-width="1.4"/>
      <path d="M${200 - w + 4} ${y + 10}Q200 ${y - 22} ${200 + w - 4} ${y + 10}" stroke="#c0142c" stroke-width="3" fill="none" stroke-dasharray="6 5"/>`;
  }
  let ribs = "";
  for (let k = -5; k <= 5; k++) ribs += `<path d="M${200 + k * 13} 214Q${200 + k * 9} 150 200 108" stroke="#c0142c" stroke-width="1.6" fill="none" opacity=".7"/>`;
  const crest = "M200 150Q150 120 112 46Q132 70 162 92Q186 108 200 112Q214 108 238 92Q268 70 288 46Q250 120 200 150Z";
  const body = `
    ${st.svg}
    <circle cx="200" cy="200" r="150" fill="url(#fbGlow)" opacity=".5"/>
    <path d="M40 330L360 70" stroke="url(#fbSlash)" stroke-width="5" opacity=".85" filter="url(#blur2)"/>
    <path d="M44 334L364 74" stroke="#fff" stroke-width="1.2" opacity=".9"/>
    <g filter="url(#drop)">
      ${guard}
      <path d="M86 206Q60 210 54 236Q80 226 104 228Z" fill="url(#fbRed)" stroke="#000" stroke-width="1.4"/>
      <path d="M314 206Q340 210 346 236Q320 226 296 228Z" fill="url(#fbRed)" stroke="#000" stroke-width="1.4"/>
      <path d="M96 216Q100 108 200 104Q300 108 304 216Z" fill="url(#fbLacq)" stroke="#000" stroke-width="1.8"/>
      ${ribs}
      <path d="M112 186Q120 124 196 114" stroke="#fff" stroke-width="3" opacity=".25" fill="none" stroke-linecap="round"/>
      <path d="M90 206Q200 186 310 206L314 222Q200 202 86 222Z" fill="url(#fbRed)" stroke="#000" stroke-width="1.5"/>
      <path d="M200 98L210 108L200 118L190 108Z" fill="url(#fbPlat)" stroke="#000" stroke-width="1"/>
      <path d="${crest}" fill="url(#fbPlat)" stroke="#1d2027" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M200 140Q160 116 128 66" stroke="#fff" stroke-width="1.6" fill="none" opacity=".8"/>
      <circle cx="200" cy="132" r="9" fill="url(#fbRed)" stroke="#fff" stroke-width="1.5"/>
    </g>
    ${sparkle(288, 48, 10, 0.95)}${sparkle(112, 48, 7, 0.8)}${sparkle(200, 132, 0, 0)}${sparkle(330, 300, 4, 0.7, "#ff8a98")}
    ${st.top}`;
  return svgDoc(defs, body);
};

// ------------------------------------------------------------------ 10. The Sovereign
A.sovereign = () => {
  const st = stage({ inner: "#2a1a4a", mid: "#0c0718", outer: "#010003", ray: "#ffe08a", rayOp: 0.05, rays: 32, dust: "#fff1c2", dustN: 90, seed: 90, cy: 190 });
  const defs =
    st.defs +
    lin("svGold", [[0, "#fff4c2"], [0.35, "#ffd35a"], [0.7, "#c98a12"], [1, "#5a3604"]], 0, 0, 1, 1) +
    lin("svGoldH", [[0, "#6b4204"], [0.45, "#fff1b8"], [0.6, "#e8b440"], [1, "#5a3604"]], 0, 0, 1, 0) +
    lin("svBlack", [[0, "#3a3546"], [0.3, "#141119"], [1, "#000"]], 0, 0, 0, 1) +
    rad("svNeb", [[0, "#8a4dff", 0.55], [0.5, "#3a1a8a", 0.25], [1, "#000", 0]]) +
    rad("svR", [[0, "#ffe0e6"], [0.35, "#ff2d4b"], [1, "#4a0010"]], 0.38, 0.32, 0.7) +
    rad("svB", [[0, "#e0f0ff"], [0.35, "#2d7bff"], [1, "#04205a"]], 0.38, 0.32, 0.7) +
    rad("svG", [[0, "#e0ffe9"], [0.35, "#1fd07a"], [1, "#03401f"]], 0.38, 0.32, 0.7) +
    rad("svV", [[0, "#f0e0ff"], [0.35, "#a33cff"], [1, "#2a0a5a"]], 0.38, 0.32, 0.7) +
    rad("svGlow", [[0, "#fff1b8", 0.9], [1, "#ffb938", 0]]);
  // Crown points (tips carry gems; the constellation joins them).
  const tips = [[104, 150], [148, 112], [200, 84], [252, 112], [296, 150]];
  const gems = ["svB", "svV", "svR", "svV", "svB"];
  const crown = `M96 270L104 150L136 214L148 112L178 202L200 84L222 202L252 112L264 214L296 150L304 270Z`;
  const stars = [[62, 92], [104, 60], [160, 46], [240, 46], [296, 60], [338, 92]];
  const line = [...stars.slice(0, 3), [200, 84], ...stars.slice(3)];
  const body = `
    ${st.svg}
    <ellipse cx="200" cy="150" rx="190" ry="130" fill="url(#svNeb)"/>
    <path d="M${line.map(([x, y]) => `${x} ${y}`).join("L")}" stroke="#fff1c2" stroke-width="1" fill="none" opacity=".55" stroke-dasharray="3 4"/>
    ${tips.map(([x, y], i) => `<path d="M${x} ${y}L${(stars[i] ?? stars[5])[0]} ${(stars[i] ?? stars[5])[1]}" stroke="#fff1c2" stroke-width=".8" opacity=".35"/>`).join("")}
    ${stars.map(([x, y]) => `${sparkle(x, y, 6, 0.95)}<circle cx="${x}" cy="${y}" r="2" fill="#fff"/>`).join("")}
    <circle cx="200" cy="190" r="140" fill="url(#svGlow)" opacity=".25"/>
    <g filter="url(#drop)">
      <path d="${crown}" fill="url(#svBlack)" stroke="url(#svGold)" stroke-width="5" stroke-linejoin="round"/>
      <path d="M104 160L134 222M148 122L176 210M200 94L200 210M252 122L224 210M296 160L266 222" stroke="#c98a12" stroke-width="1.2" opacity=".6"/>
      <rect x="88" y="262" width="224" height="34" rx="6" fill="url(#svGoldH)" stroke="#3d2502" stroke-width="1.6"/>
      <rect x="92" y="265" width="216" height="4" rx="2" fill="#fff" opacity=".55"/>
      <rect x="96" y="296" width="208" height="12" rx="4" fill="url(#svGold)" stroke="#3d2502" stroke-width="1.2"/>
      ${[["svR", 200], ["svG", 148], ["svG", 252], ["svB", 112], ["svB", 288]].map(([g, x]) => `<ellipse cx="${x}" cy="279" rx="${x === 200 ? 13 : 8}" ry="${x === 200 ? 10 : 7}" fill="url(#${g})" stroke="#3d2502" stroke-width="1.2"/>`).join("")}
      ${tips.map(([x, y], i) => `<circle cx="${x}" cy="${y - 4}" r="${i === 2 ? 13 : 9}" fill="url(#${gems[i]})" stroke="url(#svGold)" stroke-width="2.4"/><circle cx="${x - 3}" cy="${y - 8}" r="${i === 2 ? 3.6 : 2.4}" fill="#fff" opacity=".85"/>`).join("")}
      <path d="M200 214L214 232L200 252L186 232Z" fill="url(#svR)" stroke="url(#svGold)" stroke-width="2.4"/>
    </g>
    ${sparkle(200, 80, 24, 0.95)}${sparkle(200, 232, 10, 0.8)}${sparkle(60, 300, 4, 0.7)}${sparkle(340, 320, 5, 0.75)}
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
const tmp = mkdtempSync(join(tmpdir(), "legend-art-"));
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
