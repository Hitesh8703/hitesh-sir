// Generates the 32 original accolade medallions as SVG files in public/accolades/.
// Run:  node scripts/accolade-art.mjs
// Every medal shares one visual language (bevelled metal rim, beaded edge, enamel
// field, soft shadow, gloss) with its own hand-built central illustration. No text.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "accolades");

// ------------------------------------------------------------------ palette
const METAL = {
  gold: ["#fff6c4", "#f6cd52", "#c98d16", "#6e4405"],
  silver: ["#ffffff", "#dde2ea", "#9ba4b1", "#545d6a"],
  bronze: ["#ffdcb0", "#d68d48", "#9a5520", "#552a0b"],
  platinum: ["#ffffff", "#e9f0f8", "#b2bfcf", "#66758a"],
  rose: ["#ffd3c4", "#dd8063", "#a1432c", "#561a0f"],
  violet: ["#f3e9ff", "#bf98f2", "#7b4fc6", "#3b1f7a"],
};
const ENAMEL = {
  navy: ["#5b8def", "#1e3a8a", "#0b1a45"],
  royal: ["#7fb2ff", "#2563eb", "#102a6b"],
  teal: ["#6ee7d8", "#0f766e", "#053d39"],
  purple: ["#c79bff", "#6d28d9", "#2e0f63"],
  plum: ["#b38bd6", "#4c1d95", "#1d0b40"],
  crimson: ["#ff8a8a", "#b91c1c", "#4c0707"],
  ember: ["#ffb36b", "#c2410c", "#4a1404"],
  forest: ["#86efac", "#15803d", "#05341a"],
  midnight: ["#6b7bd6", "#1e1b4b", "#08061f"],
  sky: ["#bae6fd", "#0284c7", "#06304f"],
  ink: ["#7d8aa5", "#1f2a44", "#0a0f1c"],
  wine: ["#f19bb5", "#9d174d", "#3d0620"],
  sand: ["#fde7b0", "#b7791f", "#4a2c06"],
};

// Shared gradients every illustration can use.
const SHARED_DEFS = `
  <linearGradient id="mGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c4"/><stop offset=".45" stop-color="#f4c542"/><stop offset="1" stop-color="#a86d0e"/></linearGradient>
  <linearGradient id="mGoldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a86d0e"/><stop offset=".35" stop-color="#ffe58a"/><stop offset=".6" stop-color="#f4c542"/><stop offset="1" stop-color="#8f5a08"/></linearGradient>
  <linearGradient id="mSilver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#cfd6df"/><stop offset="1" stop-color="#7d8796"/></linearGradient>
  <linearGradient id="mSilverH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d8796"/><stop offset=".4" stop-color="#ffffff"/><stop offset="1" stop-color="#8a94a3"/></linearGradient>
  <linearGradient id="mBronze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd8a8"/><stop offset=".5" stop-color="#cf8540"/><stop offset="1" stop-color="#7a3f14"/></linearGradient>
  <linearGradient id="mPlat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#dfe8f3"/><stop offset="1" stop-color="#8c9db3"/></linearGradient>
  <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6dfcf"/></linearGradient>
  <linearGradient id="gPurple" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2c7ff"/><stop offset=".5" stop-color="#9b5de5"/><stop offset="1" stop-color="#4c1d95"/></linearGradient>
  <linearGradient id="gBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7e4ff"/><stop offset=".5" stop-color="#3b82f6"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient>
  <linearGradient id="gRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc2b8"/><stop offset=".5" stop-color="#ef4444"/><stop offset="1" stop-color="#8f1414"/></linearGradient>
  <linearGradient id="gGreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c6f7d6"/><stop offset=".5" stop-color="#22c55e"/><stop offset="1" stop-color="#14532d"/></linearGradient>
  <linearGradient id="gWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98b56"/><stop offset="1" stop-color="#6b3a17"/></linearGradient>
  <radialGradient id="gFlame" cx=".5" cy=".75" r=".75"><stop offset="0" stop-color="#fffbd1"/><stop offset=".3" stop-color="#ffd23f"/><stop offset=".65" stop-color="#ff7a1a"/><stop offset="1" stop-color="#c81e1e"/></radialGradient>
  <radialGradient id="gGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".4" stop-color="#fff7c2" stop-opacity=".55"/><stop offset="1" stop-color="#fff7c2" stop-opacity="0"/></radialGradient>
  <radialGradient id="gGem" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#d9f3ff"/><stop offset=".7" stop-color="#7dd3fc"/><stop offset="1" stop-color="#2563eb"/></radialGradient>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".38"/></filter>
  <filter id="blur4"><feGaussianBlur stdDeviation="4"/></filter>`;

// ------------------------------------------------------------------ helpers
const f = (n) => Math.round(n * 100) / 100;
function starPath(cx, cy, R, r = R * 0.45, points = 5, rot = -90) {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const rad = ((rot + (i * 180) / points) * Math.PI) / 180;
    const rr = i % 2 ? r : R;
    d += `${i ? "L" : "M"}${f(cx + rr * Math.cos(rad))} ${f(cy + rr * Math.sin(rad))}`;
  }
  return d + "Z";
}
const star = (cx, cy, R, fill = "url(#mGold)", stroke = "#7a4d07", sw = 1.5) =>
  `<path d="${starPath(cx, cy, R)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
   <path d="${starPath(cx, cy, R * 0.55)}" fill="#fff" opacity=".25"/>`;
const sparkle = (cx, cy, s, op = 0.9) =>
  `<path d="M${cx} ${cy - s}Q${cx + s * 0.18} ${cy - s * 0.18} ${cx + s} ${cy}Q${cx + s * 0.18} ${cy + s * 0.18} ${cx} ${cy + s}Q${cx - s * 0.18} ${cy + s * 0.18} ${cx - s} ${cy}Q${cx - s * 0.18} ${cy - s * 0.18} ${cx} ${cy - s}Z" fill="#fff" opacity="${op}"/>`;
function book(x, y, w, h, cover = "url(#gBlue)", edge = "#1e3a8a") {
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${cover}" stroke="${edge}" stroke-width="1.5"/>
    <rect x="${x + 3}" y="${y + h - 6}" width="${w - 6}" height="4" fill="url(#paper)"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h * 0.22}" rx="3" fill="#fff" opacity=".18"/>
    <rect x="${x + w * 0.15}" y="${y + h * 0.35}" width="${w * 0.7}" height="2.5" rx="1" fill="url(#mGold)"/>
  </g>`;
}
function openBook(cx, cy, w, h = w * 0.42, cover = "#7c2d12") {
  const hw = w / 2;
  return `<g>
    <path d="M${cx - hw - 4} ${cy + h * 0.15} L${cx - hw - 4} ${cy + h + 6} Q${cx - hw * 0.4} ${cy + h - 2} ${cx} ${cy + h + 8} Q${cx + hw * 0.4} ${cy + h - 2} ${cx + hw + 4} ${cy + h + 6} L${cx + hw + 4} ${cy + h * 0.15} Z" fill="${cover}"/>
    <path d="M${cx} ${cy + 6} Q${cx - hw * 0.45} ${cy - 6} ${cx - hw} ${cy + 2} L${cx - hw} ${cy + h} Q${cx - hw * 0.45} ${cy + h - 8} ${cx} ${cy + h + 4} Z" fill="url(#paper)" stroke="#b8ab8f" stroke-width="1"/>
    <path d="M${cx} ${cy + 6} Q${cx + hw * 0.45} ${cy - 6} ${cx + hw} ${cy + 2} L${cx + hw} ${cy + h} Q${cx + hw * 0.45} ${cy + h - 8} ${cx} ${cy + h + 4} Z" fill="url(#paper)" stroke="#b8ab8f" stroke-width="1"/>
    ${[0.3, 0.5, 0.7].map((t) => `<path d="M${cx - hw * 0.85} ${cy + h * t + 2} Q${cx - hw * 0.45} ${cy + h * t - 6} ${cx - 6} ${cy + h * t + 5}" stroke="#a89c80" stroke-width="1.6" fill="none"/>
    <path d="M${cx + 6} ${cy + h * t + 5} Q${cx + hw * 0.45} ${cy + h * t - 6} ${cx + hw * 0.85} ${cy + h * t + 2}" stroke="#a89c80" stroke-width="1.6" fill="none"/>`).join("")}
    <path d="M${cx} ${cy + 6} L${cx} ${cy + h + 4}" stroke="#9c8f73" stroke-width="1.4"/>
  </g>`;
}
const check = (x, y, s, color = "#16a34a", w = 5) =>
  `<path d="M${x} ${y} l${s * 0.35} ${s * 0.35} l${s * 0.75} -${s * 0.8}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
function trophy(cx, top, s = 1, fill = "url(#mGold)", edge = "#7a4d07") {
  const k = (n) => f(n * s);
  return `<g>
    <path d="M${cx - k(22)} ${top + k(8)} Q${cx - k(40)} ${top + k(8)} ${cx - k(38)} ${top + k(24)} Q${cx - k(36)} ${top + k(40)} ${cx - k(16)} ${top + k(44)}" fill="none" stroke="${fill}" stroke-width="${k(6)}"/>
    <path d="M${cx + k(22)} ${top + k(8)} Q${cx + k(40)} ${top + k(8)} ${cx + k(38)} ${top + k(24)} Q${cx + k(36)} ${top + k(40)} ${cx + k(16)} ${top + k(44)}" fill="none" stroke="${fill}" stroke-width="${k(6)}"/>
    <path d="M${cx - k(26)} ${top} L${cx + k(26)} ${top} Q${cx + k(26)} ${top + k(44)} ${cx} ${top + k(54)} Q${cx - k(26)} ${top + k(44)} ${cx - k(26)} ${top} Z" fill="${fill}" stroke="${edge}" stroke-width="1.5"/>
    <path d="M${cx - k(17)} ${top + k(4)} Q${cx - k(17)} ${top + k(34)} ${cx - k(3)} ${top + k(46)}" stroke="#fff" stroke-opacity=".55" stroke-width="${k(3)}" fill="none"/>
    <rect x="${cx - k(5)}" y="${top + k(52)}" width="${k(10)}" height="${k(12)}" fill="${fill}" stroke="${edge}" stroke-width="1"/>
    <path d="M${cx - k(18)} ${top + k(64)} L${cx + k(18)} ${top + k(64)} L${cx + k(22)} ${top + k(74)} L${cx - k(22)} ${top + k(74)} Z" fill="${fill}" stroke="${edge}" stroke-width="1.5"/>
    <rect x="${cx - k(26)}" y="${top + k(74)}" width="${k(52)}" height="${k(9)}" rx="2" fill="url(#gWood)" stroke="#3b1d08" stroke-width="1"/>
  </g>`;
}
function gradCap(cx, cy, s = 1, color = "#1f2937") {
  const k = (n) => f(n * s);
  return `<g>
    <path d="M${cx - k(22)} ${cy + k(4)} L${cx - k(22)} ${cy + k(18)} Q${cx} ${cy + k(30)} ${cx + k(22)} ${cy + k(18)} L${cx + k(22)} ${cy + k(4)} Z" fill="${color}"/>
    <path d="M${cx} ${cy - k(18)} L${cx + k(44)} ${cy} L${cx} ${cy + k(18)} L${cx - k(44)} ${cy} Z" fill="${color}" stroke="#000" stroke-opacity=".4" stroke-width="1"/>
    <path d="M${cx} ${cy - k(18)} L${cx + k(44)} ${cy} L${cx} ${cy - k(4)} L${cx - k(44)} ${cy} Z" fill="#fff" opacity=".15"/>
    <path d="M${cx} ${cy} L${cx + k(34)} ${cy + k(6)} L${cx + k(34)} ${cy + k(26)}" fill="none" stroke="url(#mGold)" stroke-width="${k(3)}"/>
    <path d="M${cx + k(29)} ${cy + k(26)} L${cx + k(39)} ${cy + k(26)} L${cx + k(36)} ${cy + k(38)} L${cx + k(32)} ${cy + k(38)} Z" fill="url(#mGold)"/>
    <circle cx="${cx}" cy="${cy}" r="${k(3.5)}" fill="url(#mGold)"/>
  </g>`;
}
function laurel(cx, cy, r, fill = "url(#mGold)") {
  // Two branches curving up from the bottom; each leaf points along the branch.
  let out = "";
  for (const side of [-1, 1]) {
    const pt = (deg) => {
      const a = (deg * Math.PI) / 180;
      return [cx + side * r * Math.sin(a), cy + r * Math.cos(a)];
    };
    const [x0, y0] = pt(20), [x1, y1] = pt(140);
    out += `<path d="M${f(x0)} ${f(y0)} A${r} ${r} 0 0 ${side > 0 ? 0 : 1} ${f(x1)} ${f(y1)}" fill="none" stroke="#a86d0e" stroke-width="2.5"/>`;
    for (let i = 0; i < 8; i++) {
      const deg = 28 + i * 15;
      const [x, y] = pt(deg);
      const tangent = side > 0 ? -deg : 180 + deg; // direction of travel along the arc
      for (const off of [-35, 35]) {
        const rot = tangent + off;
        const lx = x + 6 * Math.cos((rot * Math.PI) / 180), ly = y + 6 * Math.sin((rot * Math.PI) / 180);
        out += `<ellipse cx="${f(lx)}" cy="${f(ly)}" rx="${f(r * 0.12)}" ry="${f(r * 0.05)}" transform="rotate(${f(rot)} ${f(lx)} ${f(ly)})" fill="${fill}" stroke="#7a4d07" stroke-width=".7"/>`;
      }
    }
  }
  return `<g>${out}</g>`;
}
function coinStack(cx, base, n, rx = 18, fill = "url(#mGold)") {
  let s = "";
  for (let i = 0; i < n; i++) {
    const y = base - i * 7;
    s += `<ellipse cx="${cx}" cy="${y + 3}" rx="${rx}" ry="${rx * 0.38}" fill="#8f5a08"/><ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${rx * 0.38}" fill="${fill}" stroke="#7a4d07" stroke-width="1"/>`;
  }
  return s + `<ellipse cx="${cx}" cy="${base - (n - 1) * 7}" rx="${rx * 0.55}" ry="${rx * 0.2}" fill="none" stroke="#fff3b0" stroke-width="1.2"/>`;
}
function gear(cx, cy, R, teeth = 10, fill = "url(#mPlat)", edge = "#4b5a70") {
  let d = "";
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / teeth / 2;
    const pts = [
      [R * 0.82, a0], [R, a0 + 0.08], [R, a1 - 0.08], [R * 0.82, a1],
    ];
    for (const [rr, a] of pts) d += `${d ? "L" : "M"}${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
    const a2 = a1 + (Math.PI * 2) / teeth / 2;
    d += `L${f(cx + R * 0.82 * Math.cos(a2))} ${f(cy + R * 0.82 * Math.sin(a2))}`;
  }
  return `<path d="${d}Z" fill="${fill}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="${cx}" cy="${cy}" r="${R * 0.45}" fill="none" stroke="${edge}" stroke-width="2" opacity=".6"/>`;
}
const bolt = (cx, cy, s, fill = "url(#mGold)", edge = "#7a4d07") =>
  `<path d="M${cx + 6 * s} ${cy - 30 * s} L${cx - 14 * s} ${cy + 4 * s} L${cx - 1 * s} ${cy + 4 * s} L${cx - 8 * s} ${cy + 30 * s} L${cx + 15 * s} ${cy - 6 * s} L${cx + 2 * s} ${cy - 6 * s} Z" fill="${fill}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>`;
function flame(cx, base, s = 1) {
  const k = (n) => f(n * s);
  return `<path d="M${cx} ${base - k(78)} C${cx + k(14)} ${base - k(56)} ${cx + k(40)} ${base - k(44)} ${cx + k(36)} ${base - k(16)} C${cx + k(33)} ${base + k(4)} ${cx + k(14)} ${base + k(8)} ${cx} ${base + k(8)} C${cx - k(18)} ${base + k(8)} ${cx - k(36)} ${base - k(2)} ${cx - k(34)} ${base - k(22)} C${cx - k(32)} ${base - k(40)} ${cx - k(16)} ${base - k(42)} ${cx - k(14)} ${base - k(58)} C${cx - k(4)} ${base - k(48)} ${cx + k(2)} ${base - k(60)} ${cx} ${base - k(78)} Z" fill="url(#gFlame)" stroke="#9f1d0b" stroke-width="1.2"/>
    <path d="M${cx} ${base - k(36)} C${cx + k(10)} ${base - k(24)} ${cx + k(16)} ${base - k(14)} ${cx + k(12)} ${base - k(2)} C${cx + k(8)} ${base + k(6)} ${cx - k(8)} ${base + k(6)} ${cx - k(12)} ${base - k(2)} C${cx - k(16)} ${base - k(12)} ${cx - k(8)} ${base - k(22)} ${cx} ${base - k(36)} Z" fill="#fffbd1" opacity=".9"/>`;
}
function subjectIcons(cx, cy, r, scale = 1) {
  // statistics bars, accounts coins, macro globe, OB people, marketing megaphone
  const icons = [
    (x, y) => `<rect x="${x - 7}" y="${y - 2}" width="4" height="9" fill="url(#gBlue)"/><rect x="${x - 2}" y="${y - 8}" width="4" height="15" fill="url(#gBlue)"/><rect x="${x + 3}" y="${y - 5}" width="4" height="12" fill="url(#gBlue)"/>`,
    (x, y) => coinStack(x, y + 5, 3, 7),
    (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="url(#gBlue)" stroke="#1e3a8a"/><path d="M${x - 8} ${y} H${x + 8} M${x} ${y - 8} Q${x + 6} ${y} ${x} ${y + 8} Q${x - 6} ${y} ${x} ${y - 8}" stroke="#bfe3ff" stroke-width="1" fill="none"/>`,
    (x, y) => `<circle cx="${x - 4}" cy="${y - 4}" r="3.2" fill="url(#gPurple)"/><circle cx="${x + 4}" cy="${y - 4}" r="3.2" fill="url(#gPurple)"/><path d="M${x - 9} ${y + 7} Q${x - 4} ${y - 2} ${x + 1} ${y + 7} Z M${x - 1} ${y + 7} Q${x + 4} ${y - 2} ${x + 9} ${y + 7} Z" fill="url(#gPurple)"/>`,
    (x, y) => `<path d="M${x - 8} ${y - 3} L${x + 4} ${y - 9} L${x + 4} ${y + 7} L${x - 8} ${y + 2} Z" fill="url(#gRed)"/><rect x="${x - 11}" y="${y - 3}" width="4" height="6" fill="#7f1d1d"/>`,
  ];
  return icons
    .map((fn, i) => {
      const a = ((-90 + i * 72) * Math.PI) / 180;
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      return `<g transform="translate(${f(x)} ${f(y)}) scale(${scale}) translate(${f(-x)} ${f(-y)})"><circle cx="${f(x)}" cy="${f(y)}" r="13" fill="url(#mSilver)" stroke="#545d6a" stroke-width="1.2"/>${fn(f(x), f(y))}</g>`;
    })
    .join("");
}
function rays(color = "#fff", op = 0.1, n = 16) {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = a + Math.PI / n;
    s += `<path d="M128 128 L${f(128 + 140 * Math.cos(a))} ${f(128 + 140 * Math.sin(a))} L${f(128 + 140 * Math.cos(b))} ${f(128 + 140 * Math.sin(b))} Z" fill="${color}" opacity="${op}"/>`;
  }
  return s;
}
const stars = (pts, s = 3) => pts.map(([x, y, k = 1]) => sparkle(x, y, s * k, 0.85)).join("");

// ------------------------------------------------------------------ medal frame
function medal({ metal, enamel, body, bg = rays(), defs = "" }) {
  const m = METAL[metal], e = ENAMEL[enamel];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img">
<defs>
  <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset=".3" stop-color="${m[1]}"/><stop offset=".7" stop-color="${m[2]}"/><stop offset="1" stop-color="${m[3]}"/></linearGradient>
  <linearGradient id="rimIn" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${m[0]}"/><stop offset=".35" stop-color="${m[1]}"/><stop offset=".75" stop-color="${m[2]}"/><stop offset="1" stop-color="${m[3]}"/></linearGradient>
  <radialGradient id="enamel" cx=".5" cy=".38" r=".68"><stop offset="0" stop-color="${e[0]}"/><stop offset=".62" stop-color="${e[1]}"/><stop offset="1" stop-color="${e[2]}"/></radialGradient>
  <radialGradient id="gloss" cx=".5" cy="0" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#000" flood-opacity=".35"/></filter>
  <clipPath id="field"><circle cx="128" cy="128" r="95"/></clipPath>
  ${SHARED_DEFS}
  ${defs}
</defs>
<g filter="url(#drop)">
  <circle cx="128" cy="128" r="121" fill="url(#rim)"/>
  <circle cx="128" cy="128" r="113" fill="none" stroke="${m[3]}" stroke-opacity=".55" stroke-width="4" stroke-dasharray="1.5 5.2" stroke-linecap="round"/>
  <circle cx="128" cy="128" r="104" fill="url(#rimIn)"/>
  <circle cx="128" cy="128" r="96.5" fill="${m[3]}" opacity=".7"/>
  <circle cx="128" cy="128" r="95" fill="url(#enamel)"/>
</g>
<g clip-path="url(#field)">
  ${bg}
  <circle cx="128" cy="128" r="88" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/>
  <g filter="url(#soft)">${body}</g>
  <ellipse cx="128" cy="62" rx="86" ry="46" fill="url(#gloss)"/>
</g>
<circle cx="128" cy="128" r="120" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.5"/>
<path d="M44 92 A90 90 0 0 1 92 44" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>
${sparkle(66, 58, 7, 0.9)}
</svg>
`;
}

// ------------------------------------------------------------------ the 32 accolades
const A = {};

// 1. Statistics Specialist — golden calculator, math symbols, rising graph, trophy base
A["statistics-specialist"] = medal({
  metal: "gold", enamel: "navy",
  body: `
    <path d="M60 176 L196 176 L188 190 L68 190 Z" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="1.5"/>
    <rect x="74" y="190" width="108" height="8" rx="2" fill="url(#gWood)"/>
    <rect x="82" y="64" width="62" height="108" rx="9" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
    <rect x="90" y="73" width="46" height="20" rx="3" fill="#0b2a4a"/>
    <path d="M94 88 L103 82 L111 85 L121 77 L131 79" stroke="#5eead4" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${91 + c * 16}" y="${101 + r * 22}" width="12" height="15" rx="3" fill="${r === 2 && c === 2 ? "url(#gBlue)" : "#fff8dc"}" stroke="#9a6a10" stroke-width="1"/>`).join("")).join("")}
    <path d="M94 108 h6 M97 105 v6 M110 108 h6 M126 105 l5 6 M131 105 l-5 6 M94 130 h6 M110 128 h6 M110 132 h6 M126 130 h6 M129 127 v1 M129 133 v1" stroke="#7a4d07" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="152" y="134" width="11" height="38" rx="2" fill="url(#gBlue)" stroke="#0b1a45"/>
    <rect x="167" y="116" width="11" height="56" rx="2" fill="url(#gBlue)" stroke="#0b1a45"/>
    <rect x="182" y="96" width="11" height="76" rx="2" fill="url(#mGold)" stroke="#7a4d07"/>
    <path d="M148 128 L166 112 L178 118 L196 84" stroke="#fde68a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M196 84 l-11 2 l8 8 Z" fill="#fde68a"/>
    ${stars([[62, 110, 1], [204, 150, 0.8], [164, 74, 0.7]], 4)}`,
});

// 2. Accounts Ace — calculator, stacked coins, ledger; bronze & gold
A["accounts-ace"] = medal({
  metal: "bronze", enamel: "sand",
  body: `
    <g transform="rotate(-8 112 120)">
      <rect x="58" y="70" width="96" height="112" rx="5" fill="url(#paper)" stroke="#8a6a3a" stroke-width="1.5"/>
      <rect x="58" y="70" width="96" height="16" rx="5" fill="#14532d"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M66 ${100 + i * 13} H146" stroke="#c9b48a" stroke-width="1"/>`).join("")}
      <path d="M104 88 V178" stroke="#dc2626" stroke-width="1.2" opacity=".6"/>
      ${[0, 1, 2, 3, 4].map((i) => `<rect x="70" y="${103 + i * 13}" width="${18 + ((i * 7) % 14)}" height="3" rx="1" fill="#475569" opacity=".7"/><rect x="112" y="${103 + i * 13}" width="${22 - ((i * 5) % 10)}" height="3" rx="1" fill="#166534" opacity=".8"/>`).join("")}
    </g>
    <rect x="140" y="92" width="54" height="84" rx="8" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
    <rect x="147" y="100" width="40" height="16" rx="3" fill="#1f2937"/>
    <rect x="151" y="105" width="22" height="6" rx="1" fill="#86efac"/>
    ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${148 + c * 13}" y="${123 + r * 16}" width="10" height="11" rx="2" fill="#fff4d6" stroke="#9a6a10" stroke-width=".8"/>`).join("")).join("")}
    ${coinStack(92, 196, 5, 22)}
    ${coinStack(132, 200, 3, 17)}
    ${stars([[196, 80, 1], [64, 150, 0.7]], 4)}`,
});

// 3. Macro Master — globe with upward economic graph; blue & silver
A["macro-master"] = medal({
  metal: "silver", enamel: "royal",
  defs: `<radialGradient id="globe" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d2ecff"/><stop offset=".5" stop-color="#3b82f6"/><stop offset="1" stop-color="#0b2a6b"/></radialGradient>`,
  body: `
    <circle cx="128" cy="132" r="54" fill="url(#globe)" stroke="#0b2a6b" stroke-width="2"/>
    <path d="M100 104 q12 -8 22 2 q8 10 -4 16 q-10 4 -6 14 q-12 2 -16 -10 q-4 -14 4 -22 Z" fill="#4ade80" opacity=".85"/>
    <path d="M138 118 q14 -4 22 8 q6 12 -6 20 q-8 8 -18 2 q-6 -10 -2 -18 q-2 -8 4 -12 Z" fill="#4ade80" opacity=".85"/>
    <path d="M112 162 q10 -4 16 4 q-2 10 -12 8 Z" fill="#4ade80" opacity=".8"/>
    <ellipse cx="128" cy="132" rx="54" ry="18" fill="none" stroke="#e0f2fe" stroke-opacity=".5" stroke-width="1.2"/>
    <ellipse cx="128" cy="132" rx="22" ry="54" fill="none" stroke="#e0f2fe" stroke-opacity=".5" stroke-width="1.2"/>
    <path d="M128 78 V186" stroke="#e0f2fe" stroke-opacity=".5" stroke-width="1.2"/>
    <ellipse cx="110" cy="108" rx="16" ry="10" fill="#fff" opacity=".35"/>
    <path d="M60 176 C88 168 96 150 118 152 C138 154 146 126 166 120 C178 116 186 98 196 80" stroke="url(#mSilverH)" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M60 176 C88 168 96 150 118 152 C138 154 146 126 166 120 C178 116 186 98 196 80" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>
    <path d="M182 74 L204 70 L198 92 Z" fill="url(#mSilver)" stroke="#545d6a" stroke-width="1.5"/>
    ${[[84, 164], [118, 152], [166, 120]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#2563eb" stroke-width="2"/>`).join("")}
    ${stars([[70, 92, 1], [190, 168, 0.7]], 4)}`,
});

// 4. People Person — purple brain with connected human silhouettes; purple & silver
A["people-person"] = medal({
  metal: "silver", enamel: "purple",
  body: `
    <path d="M128 70 C108 62 84 72 82 92 C66 96 62 116 72 126 C64 140 74 158 92 158 C98 170 116 172 128 162 C140 172 158 170 164 158 C182 158 192 140 184 126 C194 116 190 96 174 92 C172 72 148 62 128 70 Z" fill="url(#gPurple)" stroke="#3b0f7a" stroke-width="2"/>
    <path d="M128 72 V160" stroke="#3b0f7a" stroke-width="2" opacity=".6"/>
    <path d="M100 86 q10 6 6 18 q-10 2 -12 12 M88 122 q12 -2 18 8 M104 144 q4 -10 14 -10 M156 86 q-10 6 -6 18 q10 2 12 12 M168 122 q-12 -2 -18 8 M152 144 q-4 -10 -14 -10" stroke="#e9d5ff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".75"/>
    <ellipse cx="108" cy="86" rx="14" ry="7" fill="#fff" opacity=".3"/>
    ${[[70, 176], [128, 194], [186, 176], [56, 112], [200, 112]].map(([x, y]) => `<path d="M128 116 L${x} ${y}" stroke="url(#mSilverH)" stroke-width="2.5" opacity=".9"/>`).join("")}
    ${[[70, 176], [128, 194], [186, 176], [56, 112], [200, 112]].map(([x, y]) => `<g><circle cx="${x}" cy="${y}" r="13" fill="url(#mSilver)" stroke="#545d6a" stroke-width="1.2"/><circle cx="${x}" cy="${y - 4}" r="3.6" fill="#5b21b6"/><path d="M${x - 7} ${y + 8} Q${x} ${y - 4} ${x + 7} ${y + 8} Z" fill="#5b21b6"/></g>`).join("")}
    <circle cx="128" cy="116" r="6" fill="#fff" opacity=".9"/>`,
});

// 5. Marketing Maven — golden megaphone, signal waves, stars; gold & red
A["marketing-maven"] = medal({
  metal: "gold", enamel: "crimson",
  body: `
    ${[0, 1, 2].map((i) => `<path d="M${168 + i * 14} ${96 - i * 8} Q${184 + i * 18} 128 ${168 + i * 14} ${160 + i * 8}" stroke="#fde68a" stroke-width="${5 - i}" fill="none" stroke-linecap="round" opacity="${0.95 - i * 0.2}"/>`).join("")}
    <g transform="rotate(-14 120 128)">
      <path d="M74 112 L150 74 Q160 70 160 82 L160 174 Q160 186 150 182 L74 144 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
      <path d="M78 116 L150 80 L150 96 L80 126 Z" fill="#fff" opacity=".35"/>
      <ellipse cx="160" cy="128" rx="10" ry="52" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="2"/>
      <ellipse cx="160" cy="128" rx="5" ry="40" fill="#7a4d07" opacity=".45"/>
      <rect x="56" y="110" width="22" height="36" rx="5" fill="url(#gRed)" stroke="#7f1d1d" stroke-width="1.5"/>
      <path d="M92 148 L100 184 L116 184 L112 152" fill="url(#gRed)" stroke="#7f1d1d" stroke-width="1.5"/>
    </g>
    ${star(196, 70, 12, "url(#mGold)")} ${star(206, 172, 9, "url(#mGold)")} ${star(62, 76, 8, "url(#mGold)")}`,
});

// 6. First Steps — bronze medal; single footprint towards an open book
A["first-steps"] = medal({
  metal: "bronze", enamel: "forest",
  body: `
    <path d="M78 196 Q110 150 150 132" stroke="#fef3c7" stroke-width="3" stroke-dasharray="4 7" fill="none" opacity=".7"/>
    ${openBook(158, 92, 70, 30, "#7c2d12")}
    <g transform="rotate(-16 98 150)">
      <path d="M100 120 C116 120 120 138 116 154 C113 168 112 180 104 188 C96 196 82 192 82 178 C82 166 88 160 88 148 C88 132 88 120 100 120 Z" fill="url(#mBronze)" stroke="#5c2f0e" stroke-width="2"/>
      <ellipse cx="99" cy="144" rx="7" ry="14" fill="#fff" opacity=".28"/>
      ${[[86, 110, 5.4], [97, 104, 6.4], [108, 105, 5.6], [117, 110, 4.8], [124, 118, 4.2]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="url(#mBronze)" stroke="#5c2f0e" stroke-width="1.5"/>`).join("")}
    </g>
    ${stars([[190, 70, 1], [200, 150, 0.6]], 4)}`,
});

// 7. Getting Serious — silver stack of three books with a checkmark
A["getting-serious"] = medal({
  metal: "silver", enamel: "teal",
  body: `
    ${book(70, 160, 112, 24, "url(#mSilver)", "#545d6a")}
    ${book(80, 134, 100, 24, "url(#gBlue)", "#1e3a8a")}
    ${book(74, 108, 106, 24, "url(#mSilver)", "#545d6a")}
    <circle cx="178" cy="84" r="24" fill="url(#gGreen)" stroke="#14532d" stroke-width="2"/>
    ${check(166, 84, 22, "#fff", 6)}
    ${stars([[68, 84, 1], [204, 136, 0.7]], 4)}`,
});

// 8. Paper Crusher — golden compressed paper stack crushed by a metal stamp
A["paper-crusher"] = medal({
  metal: "gold", enamel: "ember",
  body: `
    ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${70 + (i % 2) * 3} ${188 - i * 7} L${186 - (i % 2) * 2} ${188 - i * 7} L${190} ${194 - i * 7} L${66} ${194 - i * 7} Z" fill="${i % 2 ? "url(#paper)" : "#fff8e1"}" stroke="#b08a3e" stroke-width="1"/>`).join("")}
    <path d="M64 152 L192 152 L196 160 L60 160 Z" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="1.5"/>
    ${[[58, 148, -1], [198, 148, 1], [62, 168, -1], [194, 168, 1]].map(([x, y, s]) => `<path d="M${x} ${y} l${s * 14} -6 M${x} ${y + 4} l${s * 16} 2" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>`).join("")}
    <rect x="98" y="118" width="60" height="34" rx="4" fill="url(#mSilver)" stroke="#3f4753" stroke-width="2"/>
    <rect x="98" y="118" width="60" height="9" fill="#fff" opacity=".4"/>
    <rect x="116" y="74" width="24" height="46" rx="3" fill="url(#mSilverH)" stroke="#3f4753" stroke-width="2"/>
    <ellipse cx="128" cy="70" rx="24" ry="12" fill="url(#gRed)" stroke="#7f1d1d" stroke-width="2"/>
    <path d="M86 108 l-10 -10 M170 108 l10 -10 M128 106 v-0" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>
    ${stars([[70, 92, 1], [190, 86, 0.8]], 4)}`,
});

// 9. Academic Machine — platinum gear with books and a lightning bolt
A["academic-machine"] = medal({
  metal: "platinum", enamel: "ink",
  body: `
    ${gear(128, 118, 62, 12)}
    <circle cx="128" cy="118" r="34" fill="#1f2a44" stroke="#4b5a70" stroke-width="2"/>
    ${book(64, 168, 64, 20, "url(#gRed)", "#7f1d1d")}
    ${book(128, 168, 64, 20, "url(#gBlue)", "#1e3a8a")}
    ${book(90, 150, 76, 18, "url(#gGreen)", "#14532d")}
    ${bolt(128, 116, 1.05, "url(#mGold)")}
    ${stars([[66, 74, 1], [196, 72, 0.8]], 4)}`,
});

// 10. The All-Rounder — golden five-pointed star ringed by five subject symbols
A["all-rounder"] = medal({
  metal: "gold", enamel: "royal",
  body: `
    <circle cx="128" cy="128" r="60" fill="url(#gGlow)" opacity=".6"/>
    <path d="${starPath(128, 128, 40, 17)}" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2" stroke-linejoin="round"/>
    <path d="${starPath(128, 128, 40, 17)}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1" transform="translate(-1 -1)"/>
    <path d="M128 88 L128 128 L166 116 Z" fill="#fff" opacity=".22"/>
    ${subjectIcons(128, 128, 66, 1)}`,
});

// 11. The Completionist — elaborate trophy, graduation cap, laurel, completed checklist
A["completionist"] = medal({
  metal: "platinum", enamel: "plum",
  bg: rays("#fde68a", 0.12, 20),
  body: `
    ${laurel(128, 140, 64)}
    ${trophy(128, 82, 1.05)}
    ${gradCap(128, 74, 0.62)}
    <g transform="translate(160 132) rotate(10)">
      <rect x="0" y="0" width="38" height="50" rx="4" fill="url(#paper)" stroke="#8a7b5c" stroke-width="1.5"/>
      ${[0, 1, 2].map((i) => `<rect x="5" y="${8 + i * 14}" width="8" height="8" rx="2" fill="#dcfce7" stroke="#16a34a"/>${check(6, 12 + i * 14, 7, "#16a34a", 2.2)}<rect x="17" y="${10 + i * 14}" width="16" height="3" rx="1" fill="#64748b"/>`).join("")}
    </g>
    ${stars([[70, 76, 1.1], [190, 70, 0.9], [92, 196, 0.6]], 4)}`,
});

// 12. On Fire — bright orange-red flame rising from a metallic badge
A["on-fire"] = medal({
  metal: "rose", enamel: "ember",
  bg: rays("#ffd23f", 0.1, 18),
  body: `
    <ellipse cx="128" cy="186" rx="44" ry="10" fill="#000" opacity=".25"/>
    <path d="M86 168 L170 168 L162 188 L94 188 Z" fill="url(#mSilver)" stroke="#3f4753" stroke-width="2"/>
    <path d="M86 168 L170 168 L168 174 L88 174 Z" fill="#fff" opacity=".45"/>
    ${flame(128, 160, 1.3)}
    ${[[82, 98, 3], [176, 90, 4], [96, 70, 2.5], [168, 132, 2.5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd23f"/>`).join("")}`,
});

// 13. Unstoppable — phoenix with extended wings emerging from flames; purple, gold, orange
const phoenixWing = (side) => {
  const s = side;
  return `<path d="M128 116 C${128 + s * 18} 96 ${128 + s * 40} 82 ${128 + s * 74} 70 C${128 + s * 62} 84 ${128 + s * 70} 90 ${128 + s * 82} 92 C${128 + s * 64} 100 ${128 + s * 70} 108 ${128 + s * 80} 114 C${128 + s * 60} 116 ${128 + s * 58} 122 ${128 + s * 66} 132 C${128 + s * 44} 130 ${128 + s * 30} 132 128 140 Z" fill="url(#mGold)" stroke="#7a2d07" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M128 120 C${128 + s * 24} 104 ${128 + s * 44} 94 ${128 + s * 62} 86" stroke="#ff7a1a" stroke-width="3" fill="none"/>
  <path d="M128 128 C${128 + s * 22} 118 ${128 + s * 40} 112 ${128 + s * 58} 112" stroke="#ff7a1a" stroke-width="2.5" fill="none"/>`;
};
A["unstoppable"] = medal({
  metal: "gold", enamel: "purple",
  bg: rays("#ffb36b", 0.12, 18),
  body: `
    ${flame(128, 196, 1.15)}
    ${phoenixWing(-1)}${phoenixWing(1)}
    <path d="M128 92 C138 96 142 110 138 126 C136 142 132 156 128 170 C124 156 120 142 118 126 C114 110 118 96 128 92 Z" fill="url(#gPurple)" stroke="#3b0f7a" stroke-width="1.5"/>
    <circle cx="128" cy="90" r="10" fill="url(#gPurple)" stroke="#3b0f7a" stroke-width="1.5"/>
    <path d="M136 90 L148 94 L136 96 Z" fill="url(#mGold)"/>
    <circle cx="131" cy="88" r="2" fill="#fff"/>
    <path d="M124 82 Q118 68 128 62 Q126 72 132 78 Z" fill="url(#gFlame)"/>
    <path d="M122 170 Q112 190 102 196 M128 172 L128 198 M134 170 Q144 190 154 196" stroke="url(#mGold)" stroke-width="5" stroke-linecap="round" fill="none"/>`,
});

// 14. Early Bird — small golden bird on a clock with morning sunlight
A["early-bird"] = medal({
  metal: "bronze", enamel: "sky",
  bg: `<circle cx="128" cy="210" r="70" fill="#fde68a" opacity=".55"/>${rays("#fde68a", 0.16, 14)}`,
  body: `
    <circle cx="128" cy="140" r="48" fill="url(#mBronze)" stroke="#5c2f0e" stroke-width="2"/>
    <circle cx="128" cy="140" r="40" fill="#fffbeb" stroke="#9a5520" stroke-width="2"/>
    ${Array.from({ length: 12 }, (_, i) => { const a = (i * 30 * Math.PI) / 180; return `<path d="M${f(128 + 34 * Math.sin(a))} ${f(140 - 34 * Math.cos(a))} L${f(128 + 38 * Math.sin(a))} ${f(140 - 38 * Math.cos(a))}" stroke="#7a3f14" stroke-width="${i % 3 ? 1.5 : 3}"/>`; }).join("")}
    <path d="M128 140 L128 112 M128 140 L148 148" stroke="#3b1d08" stroke-width="4" stroke-linecap="round"/>
    <circle cx="128" cy="140" r="4" fill="#3b1d08"/>
    <circle cx="110" cy="94" r="5" fill="url(#mBronze)" stroke="#5c2f0e"/><circle cx="146" cy="94" r="5" fill="url(#mBronze)" stroke="#5c2f0e"/>
    <g transform="translate(128 74)">
      <ellipse cx="0" cy="0" rx="20" ry="15" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5"/>
      <circle cx="13" cy="-11" r="10" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5"/>
      <path d="M22 -12 L32 -9 L22 -6 Z" fill="#f97316"/>
      <circle cx="16" cy="-13" r="2.2" fill="#1f2937"/><circle cx="16.7" cy="-13.7" r=".7" fill="#fff"/>
      <path d="M-6 -2 Q-22 -6 -26 6 Q-12 6 -4 8 Z" fill="#f4c542" stroke="#7a4d07" stroke-width="1.2"/>
      <path d="M-18 4 L-30 0 L-26 10 Z" fill="#d99a1c" stroke="#7a4d07" stroke-width="1"/>
      <path d="M-2 14 v6 M6 14 v6" stroke="#f97316" stroke-width="2" stroke-linecap="round"/>
    </g>
    ${stars([[70, 72, 1], [188, 80, 0.8]], 4)}`,
});

// 15. Night Owl — owl with glowing eyes on a crescent moon among stars; dark purple & silver
const owl = (cx, cy, s, body = "url(#mSilver)", edge = "#3f4753", eyes = "#fde047") => {
  const k = (n) => f(n * s);
  return `<g>
    <path d="M${cx - k(30)} ${cy - k(26)} L${cx - k(22)} ${cy - k(44)} L${cx - k(10)} ${cy - k(30)} Q${cx} ${cy - k(34)} ${cx + k(10)} ${cy - k(30)} L${cx + k(22)} ${cy - k(44)} L${cx + k(30)} ${cy - k(26)} Q${cx + k(40)} ${cy + k(6)} ${cx + k(28)} ${cy + k(34)} Q${cx} ${cy + k(48)} ${cx - k(28)} ${cy + k(34)} Q${cx - k(40)} ${cy + k(6)} ${cx - k(30)} ${cy - k(26)} Z" fill="${body}" stroke="${edge}" stroke-width="2"/>
    <path d="M${cx - k(18)} ${cy + k(8)} Q${cx} ${cy + k(40)} ${cx + k(18)} ${cy + k(8)} Q${cx} ${cy + k(20)} ${cx - k(18)} ${cy + k(8)} Z" fill="#fff" opacity=".35"/>
    ${[-1, 1].map((d) => `<circle cx="${cx + d * k(13)}" cy="${cy - k(14)}" r="${k(12)}" fill="#1e1b4b" stroke="${edge}" stroke-width="1.5"/><circle cx="${cx + d * k(13)}" cy="${cy - k(14)}" r="${k(9)}" fill="${eyes}"/><circle cx="${cx + d * k(13)}" cy="${cy - k(14)}" r="${k(4)}" fill="#111827"/><circle cx="${cx + d * k(13) + k(2.5)}" cy="${cy - k(17)}" r="${k(1.6)}" fill="#fff"/>`).join("")}
    <path d="M${cx - k(4)} ${cy - k(4)} L${cx + k(4)} ${cy - k(4)} L${cx} ${cy + k(5)} Z" fill="url(#mGold)"/>
    ${[0, 1, 2].map((i) => `<path d="M${cx - k(12) + i * k(10)} ${cy + k(16)} q${k(4)} ${k(5)} ${k(8)} 0" stroke="${edge}" stroke-width="1.4" fill="none" opacity=".6"/>`).join("")}
  </g>`;
};
A["night-owl"] = medal({
  metal: "silver", enamel: "midnight",
  bg: `${stars([[64, 80, 0.8], [96, 60, 0.6], [190, 70, 1], [204, 112, 0.6], [60, 140, 0.5], [176, 186, 0.6], [80, 190, 0.5]], 4)}`,
  body: `
    <circle cx="128" cy="128" r="58" fill="#fde047" opacity=".14" filter="url(#blur4)"/>
    <path d="M96 196 A64 64 0 1 1 196 120 A50 50 0 1 0 96 196 Z" fill="url(#mSilver)" stroke="#3f4753" stroke-width="2"/>
    <path d="M110 186 A54 54 0 0 1 104 186" stroke="#fff" stroke-width="2" opacity=".5"/>
    ${owl(122, 132, 1.08, "url(#gPurple)", "#2e0f63")}
    <path d="M100 168 q10 6 22 2 q12 4 22 -2" stroke="url(#mGold)" stroke-width="4" fill="none" stroke-linecap="round"/>`,
});

// 16. The Sprinter — silver lightning bolt with wings and a speed trail
const wing = (x, y, side, fill = "url(#mSilver)") =>
  `<path d="M${x} ${y} C${x + side * 18} ${y - 22} ${x + side * 40} ${y - 26} ${x + side * 58} ${y - 22} C${x + side * 44} ${y - 14} ${x + side * 50} ${y - 10} ${x + side * 60} ${y - 6} C${x + side * 44} ${y - 2} ${x + side * 48} ${y + 4} ${x + side * 54} ${y + 10} C${x + side * 34} ${y + 10} ${x + side * 18} ${y + 8} ${x} ${y + 6} Z" fill="${fill}" stroke="#3f4753" stroke-width="1.5"/>
   <path d="M${x + side * 8} ${y - 2} C${x + side * 22} ${y - 14} ${x + side * 38} ${y - 18} ${x + side * 50} ${y - 18}" stroke="#fff" stroke-width="1.5" opacity=".7" fill="none"/>`;
A["sprinter"] = medal({
  metal: "silver", enamel: "royal",
  body: `
    ${[0, 1, 2, 3].map((i) => `<path d="M${50 + i * 4} ${104 + i * 16} H${96 - i * 6}" stroke="#bfdbfe" stroke-width="${5 - i}" stroke-linecap="round" opacity="${0.9 - i * 0.15}"/>`).join("")}
    ${wing(112, 116, -1)}${wing(146, 116, 1)}
    ${bolt(130, 128, 1.75, "url(#mSilver)", "#3f4753")}
    <path d="M136 80 L118 116" stroke="#fff" stroke-width="2.5" opacity=".7"/>
    ${stars([[190, 172, 0.8], [70, 172, 0.6]], 4)}`,
});

// 17. The Trailblazer — golden explorer's compass with a trophy and leading star
A["trailblazer"] = medal({
  metal: "gold", enamel: "teal",
  body: `
    <path d="M128 66 L134 82 L150 82 L137 92 L142 108 L128 98 L114 108 L119 92 L106 82 L122 82 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5" transform="translate(56 -6) scale(.7)"/>
    <circle cx="124" cy="130" r="52" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
    <circle cx="124" cy="130" r="43" fill="#f0fdfa" stroke="#9a6a10" stroke-width="2"/>
    ${Array.from({ length: 16 }, (_, i) => { const a = (i * 22.5 * Math.PI) / 180; return `<path d="M${f(124 + 37 * Math.sin(a))} ${f(130 - 37 * Math.cos(a))} L${f(124 + 41 * Math.sin(a))} ${f(130 - 41 * Math.cos(a))}" stroke="#0f766e" stroke-width="${i % 4 ? 1.2 : 2.5}"/>`; }).join("")}
    <path d="M124 94 L132 130 L124 166 L116 130 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1"/>
    <path d="M124 130 L132 130 L124 166 L116 130 Z" fill="url(#mSilver)" stroke="#3f4753" stroke-width="1"/>
    <path d="M88 130 L124 124 L160 130 L124 136 Z" fill="#0f766e" opacity=".55"/>
    <circle cx="124" cy="130" r="5" fill="url(#mGold)" stroke="#7a4d07"/>
    <rect x="118" y="72" width="12" height="8" rx="2" fill="url(#mGold)" stroke="#7a4d07"/>
    <g transform="translate(150 140) scale(.48)">${trophy(40, 20, 1)}</g>
    ${star(186, 66, 13, "url(#mGold)")}
    <path d="M182 78 L150 96" stroke="#fde68a" stroke-width="2" stroke-dasharray="3 4" opacity=".8"/>`,
});

// 18. Ahead of the Pack — large golden number-one crown with a small trophy underneath
A["ahead-of-the-pack"] = medal({
  metal: "gold", enamel: "wine",
  bg: rays("#fde68a", 0.13, 20),
  body: `
    <path d="M70 128 L78 72 L104 102 L128 60 L152 102 L178 72 L186 128 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2" stroke-linejoin="round"/>
    <path d="M78 72 L104 102 L128 60" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/>
    <rect x="68" y="124" width="120" height="18" rx="4" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="2"/>
    ${[[78, 70], [128, 58], [178, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5"/>`).join("")}
    <circle cx="128" cy="133" r="6" fill="#dc2626" stroke="#7f1d1d"/><circle cx="98" cy="133" r="4.5" fill="#2563eb"/><circle cx="158" cy="133" r="4.5" fill="#2563eb"/>
    <path d="M122 84 L134 78 L134 116 L124 116 L124 92 L120 94 Z" fill="#7a1f3d" stroke="#fde68a" stroke-width="1.5"/>
    <g transform="translate(104 140) scale(.6)">${trophy(40, 20, 1)}</g>
    ${stars([[64, 92, 1], [194, 94, 1], [82, 180, 0.6], [178, 182, 0.6]], 4)}`,
});

// 19. Podium Finisher — three-step golden podium with a trophy on the top step
A["podium-finisher"] = medal({
  metal: "silver", enamel: "royal",
  body: `
    <rect x="62" y="150" width="44" height="42" rx="2" fill="url(#mSilver)" stroke="#3f4753" stroke-width="2"/>
    <rect x="106" y="128" width="44" height="64" rx="2" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
    <rect x="150" y="162" width="44" height="30" rx="2" fill="url(#mBronze)" stroke="#5c2f0e" stroke-width="2"/>
    <rect x="62" y="150" width="44" height="7" fill="#fff" opacity=".45"/><rect x="106" y="128" width="44" height="7" fill="#fff" opacity=".45"/><rect x="150" y="162" width="44" height="7" fill="#fff" opacity=".4"/>
    ${[[84, 172, "#3f4753"], [128, 160, "#7a4d07"], [172, 180, "#5c2f0e"]].map(([x, y, c], i) => { const n = i === 1 ? 1 : i === 0 ? 2 : 3; return `<g>${Array.from({ length: n }, (_, j) => `<circle cx="${x + (j - (n - 1) / 2) * 9}" cy="${y}" r="3.2" fill="${c}"/>`).join("")}</g>`; }).join("")}
    ${trophy(128, 58, 0.84)}
    ${stars([[70, 100, 1], [190, 110, 0.9]], 4)}`,
});

// 20. The Comeback — phoenix rising from broken chains
const chainLink = (x, y, rot) => `<rect x="${x - 9}" y="${y - 5}" width="18" height="10" rx="5" fill="none" stroke="url(#mSilver)" stroke-width="4" transform="rotate(${rot} ${x} ${y})"/>`;
A["comeback"] = medal({
  metal: "rose", enamel: "crimson",
  bg: rays("#ffd23f", 0.1, 16),
  body: `
    ${chainLink(70, 178, 20)}${chainLink(86, 186, -10)}${chainLink(104, 184, 30)}
    ${chainLink(154, 184, -30)}${chainLink(172, 186, 10)}${chainLink(188, 176, -20)}
    <path d="M110 182 l6 -6 M146 182 l-6 -6" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>
    <path d="M128 176 C116 160 112 140 118 122" stroke="url(#gFlame)" stroke-width="10" fill="none" stroke-linecap="round" opacity=".8"/>
    ${phoenixWing(-1).replaceAll("128 116", "128 112")}${phoenixWing(1)}
    <path d="M128 84 C138 90 140 104 136 118 C134 132 130 146 128 158 C126 146 122 132 120 118 C116 104 118 90 128 84 Z" fill="url(#gFlame)" stroke="#9f1d0b" stroke-width="1.5"/>
    <circle cx="128" cy="80" r="10" fill="url(#gFlame)" stroke="#9f1d0b" stroke-width="1.5"/>
    <path d="M136 80 L148 82 L136 86 Z" fill="url(#mGold)"/><circle cx="131" cy="78" r="2" fill="#fff"/>
    <path d="M128 70 L128 50 M120 58 L128 48 L136 58" stroke="#fde68a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
});

// 21. The Explorer — magnifying glass over an open book with a small compass
A["explorer"] = medal({
  metal: "bronze", enamel: "forest",
  body: `
    ${openBook(116, 132, 104, 44, "#14532d")}
    <circle cx="140" cy="112" r="30" fill="#e0f2fe" fill-opacity=".35" stroke="url(#mBronze)" stroke-width="9"/>
    <circle cx="140" cy="112" r="30" fill="none" stroke="#5c2f0e" stroke-width="1.5"/>
    <path d="M124 100 a18 18 0 0 1 14 -8" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/>
    <path d="M161 133 L190 162" stroke="url(#gWood)" stroke-width="11" stroke-linecap="round"/>
    <path d="M161 133 L190 162" stroke="#3b1d08" stroke-width="1.5" stroke-linecap="round" opacity=".5"/>
    <g transform="translate(76 86)">
      <circle r="17" fill="url(#mBronze)" stroke="#5c2f0e" stroke-width="1.5"/><circle r="12" fill="#fffbeb"/>
      <path d="M0 -10 L3 0 L0 10 L-3 0 Z" fill="#dc2626"/><path d="M0 0 L3 0 L0 10 L-3 0 Z" fill="#94a3b8"/>
    </g>
    ${stars([[196, 82, 1], [68, 180, 0.6]], 4)}`,
});

// 22. The Scholar — owl with scholarly glasses and graduation cap holding an open book
A["scholar"] = medal({
  metal: "silver", enamel: "teal",
  body: `
    ${owl(128, 132, 1.12, "url(#mBronze)", "#5c2f0e", "#fef3c7")}
    <g fill="none" stroke="#1f2937" stroke-width="3"><circle cx="113" cy="116" r="12"/><circle cx="143" cy="116" r="12"/><path d="M125 116 h6"/></g>
    ${gradCap(128, 86, 0.7)}
    ${openBook(128, 160, 62, 22, "#0f766e")}
    ${stars([[66, 90, 1], [192, 160, 0.7]], 4)}`,
});

// 23. Big Brain Energy — illuminated golden brain with electric sparks
A["big-brain-energy"] = medal({
  metal: "gold", enamel: "midnight",
  bg: `<circle cx="128" cy="124" r="70" fill="url(#gGlow)" opacity=".55"/>`,
  body: `
    <path d="M128 76 C110 68 88 76 86 94 C72 98 68 116 76 126 C70 138 78 154 94 156 C100 168 116 170 128 160 C140 170 156 168 162 156 C178 154 186 138 180 126 C188 116 184 98 170 94 C168 76 146 68 128 76 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2.2"/>
    <path d="M128 78 V158" stroke="#7a4d07" stroke-width="2" opacity=".55"/>
    <path d="M102 90 q10 6 6 18 q-10 2 -12 12 M92 124 q12 -2 18 8 M106 144 q4 -10 14 -10 M154 90 q-10 6 -6 18 q10 2 12 12 M164 124 q-12 -2 -18 8 M150 144 q-4 -10 -14 -10" stroke="#a16207" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <ellipse cx="108" cy="90" rx="14" ry="7" fill="#fff" opacity=".45"/>
    ${[[62, 98, 0.45, -20], [194, 98, 0.45, 20], [70, 162, 0.38, 30], [188, 162, 0.38, -30], [128, 48, 0.4, 0]].map(([x, y, s, r]) => `<g transform="rotate(${r} ${x} ${y})">${bolt(x, y, s, "#fde047", "#a16207")}</g>`).join("")}
    ${stars([[92, 66, 0.8], [166, 66, 0.8], [128, 192, 0.7]], 4)}`,
});

// 24. Jack of All Trades — five-sided medallion, five subject symbols around a central star
const pentagon = (cx, cy, r) => Array.from({ length: 5 }, (_, i) => { const a = ((-90 + i * 72) * Math.PI) / 180; return `${i ? "L" : "M"}${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`; }).join("") + "Z";
A["jack-of-all-trades"] = medal({
  metal: "gold", enamel: "teal",
  body: `
    <path d="${pentagon(128, 130, 72)}" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${pentagon(128, 130, 60)}" fill="#0f3d3a" stroke="#fde68a" stroke-width="1.5" stroke-linejoin="round"/>
    ${star(128, 130, 22, "url(#mGold)")}
    ${subjectIcons(128, 130, 44, 0.78)}`,
});

// 25. The Hidden Gem — purple treasure chest with a glowing diamond emerging
A["hidden-gem"] = medal({
  metal: "violet", enamel: "plum",
  bg: `<circle cx="128" cy="92" r="64" fill="url(#gGlow)" opacity=".6"/>${rays("#e9d5ff", 0.12, 16)}`,
  body: `
    <path d="M70 138 L186 138 L180 192 L76 192 Z" fill="url(#gPurple)" stroke="#2e0f63" stroke-width="2"/>
    <path d="M70 138 L186 138 L184 152 L72 152 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5"/>
    <rect x="118" y="146" width="20" height="22" rx="3" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5"/>
    <circle cx="128" cy="155" r="3" fill="#3b0f7a"/><path d="M128 156 v6" stroke="#3b0f7a" stroke-width="2"/>
    <path d="M92 152 V190 M164 152 V190" stroke="url(#mGold)" stroke-width="6"/>
    <path d="M66 138 Q66 108 96 104 L160 104 Q190 108 190 138 Z" fill="url(#gPurple)" stroke="#2e0f63" stroke-width="2" transform="rotate(-14 66 138) translate(-6 -8)"/>
    <path d="M108 104 L128 70 L148 104 L128 132 Z" fill="url(#gGem)" stroke="#1e40af" stroke-width="1.5"/>
    <path d="M108 104 L148 104 M118 104 L128 70 L138 104 L128 132 Z" fill="none" stroke="#fff" stroke-width="1.2" opacity=".8"/>
    <path d="M118 104 L128 70 L128 104 Z" fill="#fff" opacity=".45"/>
    ${sparkle(156, 76, 9)}${sparkle(98, 86, 6)}${sparkle(170, 110, 5)}`,
});

// 26. The Five-Star Student — five metallic stars around a golden graduation cap
A["five-star-student"] = medal({
  metal: "platinum", enamel: "royal",
  bg: rays("#fde68a", 0.12, 20),
  body: `
    ${Array.from({ length: 5 }, (_, i) => { const a = ((-90 + i * 72) * Math.PI) / 180; return star(f(128 + 62 * Math.cos(a)), f(132 + 62 * Math.sin(a)), 15, i % 2 ? "url(#mPlat)" : "url(#mGold)", i % 2 ? "#4b5a70" : "#7a4d07"); }).join("")}
    <circle cx="128" cy="132" r="36" fill="url(#gGlow)" opacity=".6"/>
    ${gradCap(128, 128, 0.95, "#7a4d07").replaceAll('fill="#7a4d07"', 'fill="url(#mGold)"')}`,
});

// 27. No Looking Back — silver arrow pointing forward with an open book and motion trail
A["no-looking-back"] = medal({
  metal: "silver", enamel: "sky",
  body: `
    ${[0, 1, 2].map((i) => `<path d="M52 ${108 + i * 12} H${92 - i * 10}" stroke="#e0f2fe" stroke-width="${5 - i}" stroke-linecap="round" opacity="${0.9 - i * 0.2}"/>`).join("")}
    <path d="M70 108 H160 V86 L204 120 L160 154 V132 H70 Z" fill="url(#mSilver)" stroke="#3f4753" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M74 110 H160 V96 L196 120" fill="none" stroke="#fff" stroke-width="2" opacity=".7"/>
    ${openBook(114, 150, 70, 26, "#0369a1")}
    ${stars([[188, 80, 1], [70, 84, 0.7]], 4)}`,
});

// 28. The Dedicated One — golden hourglass with stacked books and a persistent flame
A["dedicated-one"] = medal({
  metal: "gold", enamel: "wine",
  body: `
    ${book(54, 172, 64, 18, "url(#gBlue)", "#1e3a8a")}
    ${book(58, 154, 56, 18, "url(#gRed)", "#7f1d1d")}
    ${book(140, 172, 62, 18, "url(#gGreen)", "#14532d")}
    <rect x="98" y="62" width="60" height="9" rx="3" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="1.5"/>
    <rect x="98" y="176" width="60" height="9" rx="3" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="1.5"/>
    <path d="M106 71 Q106 112 124 122 Q106 132 106 176 L150 176 Q150 132 132 122 Q150 112 150 71 Z" fill="#e0f2fe" fill-opacity=".45" stroke="#94a3b8" stroke-width="2"/>
    <path d="M112 84 L144 84 Q140 108 128 116 Q116 108 112 84 Z" fill="url(#mGold)"/>
    <path d="M128 118 V160" stroke="#f4c542" stroke-width="2"/>
    <path d="M110 174 Q128 146 146 174 Z" fill="url(#mGold)"/>
    <path d="M100 66 V180 M156 66 V180" stroke="url(#mGold)" stroke-width="4"/>
    <g transform="translate(170 150) scale(.42)">${flame(0, 0, 1)}</g>`,
});

// 29. Subject Loyalist — golden shield with five small subject symbols and a central star
A["subject-loyalist"] = medal({
  metal: "gold", enamel: "navy",
  body: `
    <path d="M128 58 L184 76 Q186 150 128 194 Q70 150 72 76 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M128 68 L174 82 Q174 146 128 182 Q82 146 82 82 Z" fill="#14285c" stroke="#fde68a" stroke-width="1.5"/>
    <path d="M128 58 L184 76 Q186 100 182 118 L128 68 Z" fill="#fff" opacity=".18"/>
    ${star(128, 122, 24, "url(#mGold)")}
    <g transform="translate(128 124) scale(.62) translate(-128 -124)">${subjectIcons(128, 124, 68, 1)}</g>`,
});

// 30. The Collector — ornate golden display case holding small medals
const miniMedal = (x, y, fill, ribbon) => `<path d="M${x - 5} ${y - 16} L${x} ${y - 6} L${x + 5} ${y - 16}" fill="none" stroke="${ribbon}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="8" fill="${fill}" stroke="#3b1d08" stroke-width="1"/><circle cx="${x - 2}" cy="${y - 2}" r="2.5" fill="#fff" opacity=".6"/>`;
A["collector"] = medal({
  metal: "gold", enamel: "ink",
  body: `
    <path d="M66 82 Q128 54 190 82 L190 92 L66 92 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
    <rect x="66" y="92" width="124" height="96" rx="4" fill="url(#mGoldH)" stroke="#7a4d07" stroke-width="2"/>
    <rect x="74" y="98" width="108" height="84" rx="2" fill="#2b2140"/>
    <rect x="74" y="98" width="108" height="84" rx="2" fill="#bfdbfe" opacity=".12"/>
    <path d="M74 140 H182" stroke="url(#mGold)" stroke-width="3"/>
    ${miniMedal(92, 126, "url(#mGold)", "#dc2626")}${miniMedal(116, 126, "url(#mSilver)", "#2563eb")}${miniMedal(140, 126, "url(#mBronze)", "#16a34a")}${miniMedal(164, 126, "url(#mGold)", "#7c3aed")}
    ${miniMedal(104, 168, "url(#mPlat)", "#0ea5e9")}${miniMedal(128, 168, "url(#mGold)", "#f97316")}${miniMedal(152, 168, "url(#mSilver)", "#db2777")}
    <path d="M80 102 L100 102 L80 132 Z" fill="#fff" opacity=".18"/>
    <rect x="60" y="188" width="136" height="8" rx="2" fill="url(#gWood)"/>
    ${star(128, 70, 8, "url(#mGold)")}`,
});

// 31. All Eyes, No Action — cartoon eyes staring at a textbook, unfinished checklist; red & bronze
A["all-eyes-no-action"] = medal({
  metal: "bronze", enamel: "crimson",
  body: `
    ${[-1, 1].map((d) => `<g><ellipse cx="${128 + d * 24}" cy="92" rx="22" ry="27" fill="#fff" stroke="#3b1d08" stroke-width="2.5"/><circle cx="${128 + d * 24 - 2}" cy="104" r="11" fill="#3b2a1a"/><circle cx="${128 + d * 24 - 2}" cy="104" r="5" fill="#000"/><circle cx="${128 + d * 24 + 2}" cy="99" r="3" fill="#fff"/></g>`).join("")}
    <path d="M98 64 q10 -6 20 0 M138 64 q10 -6 20 0" stroke="#3b1d08" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${openBook(118, 138, 82, 32, "#991b1b")}
    <g transform="translate(160 132) rotate(8)">
      <rect x="0" y="0" width="34" height="46" rx="4" fill="url(#paper)" stroke="#8a6a3a" stroke-width="1.5"/>
      <rect x="5" y="7" width="7" height="7" rx="1.5" fill="#dcfce7" stroke="#16a34a"/>${check(6, 10, 6, "#16a34a", 2)}
      <rect x="5" y="20" width="7" height="7" rx="1.5" fill="#fff" stroke="#9ca3af"/><rect x="5" y="33" width="7" height="7" rx="1.5" fill="#fff" stroke="#9ca3af"/>
      <rect x="15" y="9" width="14" height="3" rx="1" fill="#64748b"/><rect x="15" y="22" width="14" height="3" rx="1" fill="#cbd5e1"/><rect x="15" y="35" width="14" height="3" rx="1" fill="#cbd5e1"/>
    </g>
    <path d="M72 190 q6 -8 12 0 q6 8 12 0" stroke="#fecaca" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/>`,
});

// 32. Insane Skill Issue — confused purple ghost in glasses holding an unopened textbook
A["insane-skill-issue"] = medal({
  metal: "silver", enamel: "purple",
  body: `
    <path d="M86 196 L86 116 C86 84 106 64 128 64 C150 64 170 84 170 116 L170 196 L158 186 L146 196 L134 186 L122 196 L110 186 L98 196 Z" fill="url(#gPurple)" stroke="#2e0f63" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="112" cy="90" rx="12" ry="18" fill="#fff" opacity=".3"/>
    <g fill="#fff" stroke="#1f2937" stroke-width="3"><circle cx="113" cy="114" r="12"/><circle cx="145" cy="114" r="12"/></g>
    <path d="M125 114 h8" stroke="#1f2937" stroke-width="3"/>
    <circle cx="116" cy="116" r="4.5" fill="#1f2937"/><circle cx="142" cy="112" r="4.5" fill="#1f2937"/>
    <path d="M100 96 q8 -6 16 -2 M142 92 q8 2 14 8" stroke="#2e0f63" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M118 140 q6 -5 12 0 q6 5 12 0" stroke="#2e0f63" stroke-width="3" fill="none" stroke-linecap="round"/>
    <ellipse cx="104" cy="132" rx="6" ry="3.5" fill="#f472b6" opacity=".6"/><ellipse cx="154" cy="132" rx="6" ry="3.5" fill="#f472b6" opacity=".6"/>
    <g transform="rotate(-6 128 166)">
      <rect x="100" y="152" width="56" height="34" rx="4" fill="url(#gBlue)" stroke="#1e3a8a" stroke-width="2"/>
      <rect x="104" y="180" width="48" height="4" fill="url(#paper)"/>
      <rect x="114" y="164" width="28" height="3" rx="1" fill="url(#mGold)"/>
      <path d="M100 166 H156" stroke="#dc2626" stroke-width="3" opacity=".85"/>
    </g>
    <ellipse cx="94" cy="166" rx="9" ry="7" fill="url(#gPurple)" stroke="#2e0f63" stroke-width="1.5"/><ellipse cx="162" cy="166" rx="9" ry="7" fill="url(#gPurple)" stroke="#2e0f63" stroke-width="1.5"/>
    <path d="M178 66 q0 -14 14 -14 q14 0 14 12 q0 9 -10 13 q-5 2 -5 9" stroke="url(#mSilverH)" stroke-width="7" fill="none" stroke-linecap="round"/>
    <circle cx="191" cy="98" r="4.5" fill="url(#mSilver)"/>`,
});

// ------------------------------------------------------------------ the 16 accolades of part 4
// Same frame, metals and lighting as the 32 above; one bold central symbol each so they
// stay readable at 28–40 px. Numbers are drawn as embossed metal shapes (no text or fonts).

/** Embossed metal stroke: dark under-layer, metal face, thin highlight. */
const emboss = (d, w, face = "url(#mGold)", under = "#5c3a06") =>
  `<path d="${d}" fill="none" stroke="${under}" stroke-width="${w + 5}" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 2.5)"/>
   <path d="${d}" fill="none" stroke="${face}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>
   <path d="${d}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="${f(w * 0.18)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(-1 -1.5)"/>`;
const digit = {
  0: (x, y, w, h) => `M${x + w / 2} ${y} C${x + w * 1.05} ${y} ${x + w} ${y + h} ${x + w / 2} ${y + h} C${x} ${y + h} ${x - w * 0.05} ${y} ${x + w / 2} ${y} Z`,
  5: (x, y, w, h) => `M${x + w} ${y} L${x + w * 0.12} ${y} L${x} ${y + h * 0.45} C${x + w * 0.35} ${y + h * 0.33} ${x + w * 1.02} ${y + h * 0.36} ${x + w} ${y + h * 0.7} C${x + w * 0.98} ${y + h * 1.02} ${x + w * 0.25} ${y + h * 1.06} ${x - w * 0.02} ${y + h * 0.84}`,
  9: (x, y, w, h) => `M${x + w} ${y + h * 0.36} C${x + w} ${y + h * 0.68} ${x} ${y + h * 0.68} ${x} ${y + h * 0.33} C${x} ${y - h * 0.02} ${x + w} ${y - h * 0.02} ${x + w} ${y + h * 0.36} C${x + w} ${y + h * 0.75} ${x + w * 0.7} ${y + h} ${x + w * 0.1} ${y + h}`,
};
/** A ring of `n` arcs, the first `filled` of them lit (a progress dial). */
function segmentRing(cx, cy, r, n, filled, lit, dim, w = 12, gapDeg = 5) {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a0 = ((-90 + (i * 360) / n + gapDeg / 2) * Math.PI) / 180, a1 = ((-90 + ((i + 1) * 360) / n - gapDeg / 2) * Math.PI) / 180;
    const p = (a) => `${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`;
    s += `<path d="M${p(a0)} A${r} ${r} 0 0 1 ${p(a1)}" fill="none" stroke="${i < filled ? lit : dim}" stroke-width="${w}"/>`;
  }
  return s;
}
const speedLines = (x, y, n, len, gap, color = "#fff", op = 0.75) =>
  Array.from({ length: n }, (_, i) => `<path d="M${x} ${y + i * gap} h-${len - i * 6}" stroke="${color}" stroke-opacity="${op}" stroke-width="4" stroke-linecap="round"/>`).join("");

// 33. Fresh Off the Press — a freshly folded newspaper, still steaming, with a podium "1"
A["fresh-off-the-press"] = medal({
  metal: "silver", enamel: "ember",
  body: `
    <path d="M70 98 L172 84 L186 176 L84 190 Z" fill="#cbbf9f" stroke="#6b5b3a" stroke-width="1.5"/>
    <path d="M64 92 L166 80 L178 172 L76 184 Z" fill="url(#paper)" stroke="#6b5b3a" stroke-width="2"/>
    <path d="M76 100 L160 90 L163 112 L79 122 Z" fill="#1f2937"/>
    <path d="M84 106 L150 98" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
    <rect x="82" y="128" width="34" height="30" transform="rotate(-7 99 143)" fill="url(#gRed)" stroke="#7f1d1d"/>
    ${[0, 1, 2, 3].map((i) => `<path d="M${124} ${132 + i * 9} L${160} ${128 + i * 9}" stroke="#8a8270" stroke-width="3" stroke-linecap="round"/>`).join("")}
    ${[0, 1].map((i) => `<path d="M${86} ${166 + i * 8} L${166} ${157 + i * 8}" stroke="#8a8270" stroke-width="3" stroke-linecap="round"/>`).join("")}
    <path d="M100 74 q-8 -10 0 -20 q8 -10 0 -20 M122 72 q-8 -10 0 -20 q8 -10 0 -20 M144 70 q-8 -10 0 -20 q8 -10 0 -20" stroke="#fff" stroke-opacity=".7" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="182" cy="86" r="20" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2"/>
    ${emboss("M178 78 L184 74 L184 98", 5, "url(#mGold)", "#7a4d07")}
    ${stars([[58, 150, 0.9], [196, 186, 0.7]], 4)}`,
});

// 34. The Perfect Ledger — a ledger clipboard, every line ticked, crowned by an infinity loop
A["perfect-ledger"] = medal({
  metal: "platinum", enamel: "teal",
  body: `
    <rect x="76" y="72" width="104" height="124" rx="10" fill="url(#gWood)" stroke="#3b1d08" stroke-width="2"/>
    <rect x="86" y="84" width="84" height="104" rx="4" fill="url(#paper)" stroke="#9c8f73"/>
    <rect x="108" y="64" width="40" height="18" rx="5" fill="url(#mPlat)" stroke="#4b5a70" stroke-width="1.5"/>
    ${[0, 1, 2, 3].map((i) => `<rect x="94" y="${100 + i * 21}" width="14" height="14" rx="3" fill="#ecfdf5" stroke="#0f766e" stroke-width="1.5"/>${check(96, 107 + i * 21, 11, "#059669", 3.5)}<path d="M116 ${107 + i * 21} H160" stroke="#a89c80" stroke-width="3" stroke-linecap="round"/>`).join("")}
    ${emboss("M128 52 C118 38 98 38 98 52 C98 66 118 66 128 52 C138 38 158 38 158 52 C158 66 138 66 128 52 Z", 7, "url(#mPlat)", "#334155")}
    ${stars([[64, 112, 0.9], [194, 160, 0.8]], 4)}`,
});

// 35. Triple Threat — three interlocking shields (three subjects, one day) under one star
A["triple-threat"] = medal({
  metal: "gold", enamel: "crimson",
  body: (() => {
    const shield = (cx, cy, s, fill, edge, rot) =>
      `<g transform="rotate(${rot} ${cx} ${cy})"><path d="M${cx} ${cy - 30 * s} L${cx + 24 * s} ${cy - 20 * s} L${cx + 22 * s} ${cy + 8 * s} Q${cx + 16 * s} ${cy + 26 * s} ${cx} ${cy + 34 * s} Q${cx - 16 * s} ${cy + 26 * s} ${cx - 22 * s} ${cy + 8 * s} L${cx - 24 * s} ${cy - 20 * s} Z" fill="${fill}" stroke="${edge}" stroke-width="2"/>
       <path d="M${cx} ${cy - 22 * s} L${cx + 16 * s} ${cy - 15 * s} L${cx + 15 * s} ${cy + 6 * s} Q${cx + 11 * s} ${cy + 18 * s} ${cx} ${cy + 24 * s} Z" fill="#fff" opacity=".18"/></g>`;
    return `
      ${shield(92, 140, 1.15, "url(#gBlue)", "#1e3a8a", -16)}
      ${shield(164, 140, 1.15, "url(#gGreen)", "#14532d", 16)}
      ${shield(128, 124, 1.35, "url(#mGold)", "#7a4d07", 0)}
      ${bolt(128, 124, 0.85, "url(#gRed)", "#7f1d1d")}
      ${star(128, 66, 15)}
      ${stars([[70, 92, 0.9], [188, 92, 0.9]], 4)}`;
  })(),
});

// 36. The Full Spectrum — a spectrum dial of every subject around a golden book
A["full-spectrum"] = medal({
  metal: "violet", enamel: "midnight",
  body: `
    <circle cx="128" cy="128" r="72" fill="none" stroke="#0b0820" stroke-opacity=".6" stroke-width="22"/>
    ${(() => {
      const cols = ["#f43f5e", "#f59e0b", "#facc15", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"];
      return cols.map((c, i) => segmentRing(128, 128, 72, 8, 8, c, c, 16, 4).match(/<path[^>]*\/>/g)[i]).join("");
    })()}
    <circle cx="128" cy="128" r="81" fill="none" stroke="url(#mSilverH)" stroke-opacity=".7" stroke-width="2"/>
    <circle cx="128" cy="128" r="62" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.5"/>
    ${openBook(128, 104, 92, 40, "#7c2d12")}
    ${gradCap(128, 98, 0.62)}
    ${stars([[128, 168, 1.1]], 5)}`,
});

// 37. The Rapid Response — a polished stopwatch, hand just past twelve, speed trails behind
A["rapid-response"] = medal({
  metal: "silver", enamel: "sky",
  body: `
    ${speedLines(84, 118, 4, 40, 14)}
    <rect x="140" y="52" width="20" height="16" rx="3" fill="url(#mSilver)" stroke="#545d6a" stroke-width="1.5"/>
    <rect x="132" y="44" width="36" height="11" rx="4" fill="url(#mSilverH)" stroke="#545d6a" stroke-width="1.5"/>
    <path d="M182 74 l10 -10" stroke="url(#mSilverH)" stroke-width="8" stroke-linecap="round"/>
    <circle cx="150" cy="134" r="58" fill="url(#mSilver)" stroke="#545d6a" stroke-width="2"/>
    <circle cx="150" cy="134" r="48" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>
    ${Array.from({ length: 12 }, (_, i) => { const a = (i * 30 * Math.PI) / 180; return `<path d="M${f(150 + 40 * Math.sin(a))} ${f(134 - 40 * Math.cos(a))} L${f(150 + 45 * Math.sin(a))} ${f(134 - 45 * Math.cos(a))}" stroke="#334155" stroke-width="${i % 3 ? 2 : 4}" stroke-linecap="round"/>`; }).join("")}
    <path d="M150 134 L150 86 A48 48 0 0 1 184 100 Z" fill="#38bdf8" opacity=".35"/>
    <path d="M150 134 L176 104" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>
    <path d="M150 134 L150 98" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>
    <circle cx="150" cy="134" r="6" fill="url(#mGold)" stroke="#7a4d07"/>
    ${stars([[70, 170, 0.9], [200, 70, 0.7]], 4)}`,
});

// 38. The Deep End — a glowing brain rising from a stack of study books over deep water
A["deep-end"] = medal({
  metal: "rose", enamel: "teal",
  body: `
    <path d="M30 176 Q58 166 86 176 T142 176 T198 176 T254 176 V230 H30 Z" fill="#0e7490" opacity=".75"/>
    <path d="M30 188 Q58 178 86 188 T142 188 T198 188 T254 188" fill="none" stroke="#a5f3fc" stroke-opacity=".6" stroke-width="3"/>
    ${book(84, 154, 88, 18, "url(#gRed)", "#7f1d1d")}
    ${book(90, 136, 76, 18, "url(#gBlue)", "#1e3a8a")}
    ${book(80, 118, 96, 18, "url(#gPurple)", "#4c1d95")}
    <circle cx="128" cy="84" r="40" fill="url(#gGlow)"/>
    <path d="M128 52 C112 46 94 54 96 70 C84 74 84 94 98 98 C100 112 118 114 126 106 L128 104 L130 106 C138 114 156 112 158 98 C172 94 172 74 160 70 C162 54 144 46 128 52 Z" fill="#fbcfe8" stroke="#9d174d" stroke-width="2.5"/>
    <path d="M128 54 V104 M110 62 q8 6 2 14 q-8 6 0 14 M146 62 q-8 6 -2 14 q8 6 0 14 M100 82 h10 M146 82 h10" stroke="#be185d" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${stars([[70, 70, 0.9], [188, 60, 0.8], [194, 120, 0.6]], 4)}`,
});

// 39. The Double Century — an embossed golden 50 inside a laurel wreath
A["double-century"] = medal({
  metal: "gold", enamel: "wine",
  bg: rays("#fff", 0.12, 20),
  body: `
    ${laurel(128, 132, 74)}
    ${emboss(digit[5](82, 92, 38, 70), 13)}
    ${emboss(digit[0](136, 92, 40, 70), 13)}
    ${star(128, 190, 11)}`,
});

// 40. The Subject Marathon — a winged running shoe at full sprint, motion trails behind
A["subject-marathon"] = medal({
  metal: "bronze", enamel: "ember",
  body: `
    ${speedLines(78, 112, 4, 44, 15)}
    <path d="M86 150 C90 120 104 104 124 100 L134 116 C146 118 160 122 174 130 C190 136 198 146 196 156 L194 166 L88 166 Z" fill="url(#gRed)" stroke="#7f1d1d" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M124 100 L134 116 L114 126 Z" fill="#fff" opacity=".25"/>
    <path d="M86 166 L194 166 L192 178 Q140 184 90 178 Z" fill="url(#paper)" stroke="#6b5b3a" stroke-width="2"/>
    ${[0, 1, 2].map((i) => `<path d="M${118 + i * 12} ${120 + i * 4} l10 8" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>`).join("")}
    <path d="M100 150 C130 148 160 150 190 156" stroke="url(#mGold)" stroke-width="4" fill="none"/>
    ${[[-128, 36], [-146, 31], [-164, 26]].map(([deg, len]) => {
      const a = (deg * Math.PI) / 180, cx = 108 + (len / 2) * Math.cos(a), cy = 116 + (len / 2) * Math.sin(a);
      return `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${len / 2}" ry="7.5" transform="rotate(${deg} ${f(cx)} ${f(cy)})" fill="url(#mGold)" stroke="#7a4d07" stroke-width="1.5"/>
              <path d="M108 116 L${f(108 + len * 0.8 * Math.cos(a))} ${f(116 + len * 0.8 * Math.sin(a))}" stroke="#7a4d07" stroke-opacity=".6" stroke-width="1.2"/>`;
    }).join("")}
    ${stars([[180, 84, 1], [64, 176, 0.7]], 4)}`,
});

// 41. The Early Adopter — a rocket launching on a column of fire, trailing stars
A["early-adopter"] = medal({
  metal: "platinum", enamel: "royal",
  body: `
    <path d="M128 222 C108 196 112 176 128 162 C144 176 148 196 128 222 Z" fill="url(#gFlame)"/>
    <path d="M128 204 C120 192 122 182 128 174 C134 182 136 192 128 204 Z" fill="#fffbd1"/>
    <path d="M128 44 C152 64 160 100 154 150 L102 150 C96 100 104 64 128 44 Z" fill="url(#mPlat)" stroke="#4b5a70" stroke-width="2.5"/>
    <path d="M128 44 C140 56 146 72 148 88 L108 88 C110 72 116 56 128 44 Z" fill="url(#gRed)" stroke="#7f1d1d" stroke-width="2"/>
    <circle cx="128" cy="110" r="14" fill="url(#gGem)" stroke="#4b5a70" stroke-width="3"/>
    <path d="M102 122 L78 156 L82 168 L104 150 Z M154 122 L178 156 L174 168 L152 150 Z" fill="url(#gRed)" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round"/>
    <path d="M112 150 L144 150 L140 164 L116 164 Z" fill="url(#mSilverH)" stroke="#4b5a70" stroke-width="1.5"/>
    <path d="M112 60 C116 52 122 48 128 46" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${stars([[66, 74, 1.1], [190, 92, 0.9], [72, 130, 0.6], [186, 150, 0.6]], 4)}`,
});

// 42. The Last Piece — a puzzle almost complete; the final golden piece drops into place
A["last-piece"] = medal({
  metal: "gold", enamel: "purple",
  body: (() => {
    // Square tile with a knob on the right and bottom (scaled 1 = 44 px).
    const tile = (x, y, fill, edge, knobs) => {
      const s = 44, r = 9.5;
      let d = `M${x} ${y} H${x + s}`;
      d += knobs.r ? ` V${y + s * 0.32} A${r} ${r} 0 1 1 ${x + s} ${y + s * 0.68} V${y + s}` : ` V${y + s}`;
      d += knobs.b ? ` H${x + s * 0.68} A${r} ${r} 0 1 1 ${x + s * 0.32} ${y + s} H${x}` : ` H${x}`;
      return `<path d="${d} Z" fill="${fill}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>`;
    };
    return `
      ${tile(84, 92, "url(#mSilver)", "#545d6a", { r: 1, b: 1 })}
      ${tile(128, 92, "url(#mSilver)", "#545d6a", { b: 1 })}
      ${tile(84, 136, "url(#mSilver)", "#545d6a", { r: 1 })}
      <rect x="128" y="136" width="44" height="44" fill="#1e0b3a" opacity=".7" rx="2"/>
      ${tile(128, 92, "url(#mSilver)", "#545d6a", { b: 1 })}
      ${tile(84, 136, "url(#mSilver)", "#545d6a", { r: 1 })}
      <circle cx="166" cy="140" r="42" fill="url(#gGlow)"/>
      <g transform="translate(22 -26) rotate(-16 150 158)">${tile(128, 136, "url(#mGold)", "#7a4d07", { r: 1 })}
        <path d="M134 142 h30" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M150 164 v10 M160 160 v14" stroke="#fde68a" stroke-opacity=".8" stroke-width="2.5" stroke-dasharray="3 4" stroke-linecap="round"/>
      <path d="M176 104 l8 -14 M190 116 l14 -6 M168 94 l2 -14" stroke="#fde68a" stroke-width="3.5" stroke-linecap="round"/>
      ${stars([[64, 84, 0.9], [70, 190, 0.7]], 4)}`;
  })(),
});

// 43. The Finisher — a precision completion ring, nine-tenths lit, with an emerald check
A["finisher"] = medal({
  metal: "gold", enamel: "forest",
  body: `
    <circle cx="128" cy="128" r="70" fill="none" stroke="#052e16" stroke-opacity=".55" stroke-width="22"/>
    ${segmentRing(128, 128, 70, 10, 9, "url(#mGoldH)", "#14532d", 18, 3)}
    <circle cx="128" cy="128" r="56" fill="url(#mPlat)" stroke="#4b5a70" stroke-width="2"/>
    <circle cx="128" cy="128" r="46" fill="#ecfdf5" stroke="#86efac" stroke-width="2"/>
    ${check(102, 128, 50, "#15803d", 13)}
    ${check(102, 128, 50, "#4ade80", 6)}
    <circle cx="${f(128 + 70 * Math.cos((-90 + 324) * Math.PI / 180))}" cy="${f(128 + 70 * Math.sin((-90 + 324) * Math.PI / 180))}" r="9" fill="url(#gGlow)"/>
    ${stars([[196, 70, 0.8]], 4)}`,
});

// 44. The Subject Circuit — five subject nodes wired to a glowing core
A["subject-circuit"] = medal({
  metal: "silver", enamel: "midnight",
  bg: `<path d="${Array.from({ length: 8 }, (_, i) => `M${40 + i * 25} 40 V216`).join(" ")}" stroke="#60a5fa" stroke-opacity=".07" stroke-width="1.5"/>`,
  body: `
    ${Array.from({ length: 5 }, (_, i) => { const a = ((-90 + i * 72) * Math.PI) / 180, b = ((-90 + (i + 1) * 72) * Math.PI) / 180; const p = (t, r) => `${f(128 + r * Math.cos(t))} ${f(128 + r * Math.sin(t))}`;
      return `<path d="M128 128 L${p(a, 62)}" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/><path d="M128 128 L${p(a, 62)}" stroke="#e0f2fe" stroke-width="1.5"/>
              <path d="M${p(a, 62)} A62 62 0 0 1 ${p(b, 62)}" fill="none" stroke="url(#mSilverH)" stroke-width="3"/>`; }).join("")}
    <circle cx="128" cy="128" r="24" fill="url(#gGlow)"/>
    <circle cx="128" cy="128" r="15" fill="url(#gGem)" stroke="#1e3a8a" stroke-width="2.5"/>
    ${subjectIcons(128, 128, 62, 1.15)}
    ${stars([[196, 196, 0.6]], 4)}`,
});

// 45. The Comeback Reader — an open book with a powerful arrow sweeping up around it
A["comeback-reader"] = medal({
  metal: "silver", enamel: "navy",
  body: `
    <ellipse cx="128" cy="176" rx="62" ry="10" fill="#000" opacity=".25"/>
    ${openBook(128, 120, 112, 46)}
    <path d="M74 172 C40 140 56 82 110 70 C138 64 160 72 176 88" fill="none" stroke="#7a4d07" stroke-width="15" stroke-linecap="round" transform="translate(0 2.5)"/>
    <path d="M74 172 C40 140 56 82 110 70 C138 64 160 72 176 88" fill="none" stroke="url(#mGold)" stroke-width="11" stroke-linecap="round"/>
    <path d="M188 68 L194 104 L160 94 Z" fill="url(#mGold)" stroke="#7a4d07" stroke-width="2" stroke-linejoin="round"/>
    <path d="M64 120 C66 100 80 84 102 78" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${stars([[196, 150, 0.9], [90, 60, 0.6]], 4)}`,
});

// 46. The 90 Club — a platinum shield bearing an embossed 90, ringed by five lit segments
A["ninety-club"] = medal({
  metal: "platinum", enamel: "plum",
  body: `
    ${segmentRing(128, 128, 78, 5, 5, "url(#mGoldH)", "#000", 10, 8)}
    <path d="M128 66 L172 80 L170 130 Q164 166 128 186 Q92 166 86 130 L84 80 Z" fill="url(#mPlat)" stroke="#4b5a70" stroke-width="2.5"/>
    <path d="M128 74 L164 86 L162 128 Q157 158 128 176 Z" fill="#fff" opacity=".25"/>
    ${emboss(digit[9](94, 96, 30, 58), 10, "url(#gPurple)", "#2e0f63")}
    ${emboss(digit[0](132, 96, 30, 58), 10, "url(#gPurple)", "#2e0f63")}
    ${stars([[196, 70, 0.8], [62, 186, 0.7]], 4)}`,
});

// 47. The Weekend Warrior — a two-day calendar page split by a violet lightning bolt
A["weekend-warrior"] = medal({
  metal: "gold", enamel: "purple",
  body: `
    <rect x="70" y="78" width="116" height="104" rx="10" fill="url(#paper)" stroke="#4c1d95" stroke-width="2.5"/>
    <rect x="70" y="78" width="116" height="26" rx="10" fill="url(#gPurple)" stroke="#4c1d95" stroke-width="2.5"/>
    <rect x="70" y="94" width="116" height="10" fill="url(#gPurple)"/>
    <rect x="88" y="66" width="10" height="24" rx="4" fill="url(#mGold)" stroke="#7a4d07"/>
    <rect x="158" y="66" width="10" height="24" rx="4" fill="url(#mGold)" stroke="#7a4d07"/>
    <path d="M128 106 V180" stroke="#c4b5fd" stroke-width="2" stroke-dasharray="4 4"/>
    <rect x="80" y="116" width="40" height="56" rx="6" fill="#ede9fe" stroke="#a78bfa"/>
    <rect x="136" y="116" width="40" height="56" rx="6" fill="#ede9fe" stroke="#a78bfa"/>
    ${[0, 1].map((i) => `<rect x="${86 + i * 56}" y="122" width="28" height="7" rx="2" fill="#8b5cf6"/>`).join("")}
    <g filter="url(#soft)">${bolt(130, 140, 1.55, "url(#mGold)", "#7a4d07")}</g>
    <path d="M100 140 l-6 -10 M162 152 l8 8 M154 112 l8 -6" stroke="#c4b5fd" stroke-width="3" stroke-linecap="round"/>
    ${stars([[62, 84, 0.8], [196, 186, 0.8]], 4)}`,
});

// 48. The Full-Circle Finisher — three closed rings (gold, platinum, prismatic) locked together
A["full-circle-finisher"] = medal({
  metal: "platinum", enamel: "midnight",
  bg: rays("#c4b5fd", 0.12, 24),
  defs: `<linearGradient id="prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0abfc"/><stop offset=".33" stop-color="#a5f3fc"/><stop offset=".66" stop-color="#fde68a"/><stop offset="1" stop-color="#c4b5fd"/></linearGradient>`,
  body: (() => {
    const R = 31;
    const ring = (cx, cy, stroke, edge) =>
      `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${edge}" stroke-width="13"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${stroke}" stroke-width="9"/>
       <path d="M${cx - 21} ${cy - 14} A${R} ${R} 0 0 1 ${cx + 5} ${cy - 27}" stroke="#fff" stroke-opacity=".65" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    // Re-draw a short arc of a ring on top, so the rings look linked rather than stacked.
    const over = (cx, cy, a0, a1, stroke, edge) => {
      const p = (a) => `${f(cx + R * Math.cos((a * Math.PI) / 180))} ${f(cy + R * Math.sin((a * Math.PI) / 180))}`;
      return `<path d="M${p(a0)} A${R} ${R} 0 0 1 ${p(a1)}" fill="none" stroke="${edge}" stroke-width="13"/><path d="M${p(a0)} A${R} ${R} 0 0 1 ${p(a1)}" fill="none" stroke="${stroke}" stroke-width="9"/>`;
    };
    return `
      <circle cx="128" cy="130" r="62" fill="url(#gGlow)" opacity=".55"/>
      ${ring(128, 102, "url(#mGold)", "#7a4d07")}
      ${ring(103, 146, "url(#mPlat)", "#4b5a70")}
      ${ring(153, 146, "url(#prism)", "#6d28d9")}
      ${over(128, 102, 100, 140, "url(#mGold)", "#7a4d07")}
      ${over(103, 146, -20, 20, "url(#mPlat)", "#4b5a70")}
      ${over(153, 146, 220, 260, "url(#prism)", "#6d28d9")}
      ${star(128, 54, 10)}
      ${sparkle(128, 132, 8, 1)}
      ${stars([[64, 84, 1], [192, 84, 1], [128, 196, 0.8]], 5)}`;
  })(),
});

// ------------------------------------------------------------------ the secret accolade
// The Enigma: an iridescent holographic rim, an obsidian starfield, and a floating crystal
// with a glowing keyhole, ringed by orbiting sigil dots. Not stored in public/ — it is served
// only to signed-in members once somebody has earned it.
function enigmaMedal() {
  const orbit = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 3 === 0 ? 2.6 : 1.4;
    return `<circle cx="${f(128 + 78 * Math.cos(a))}" cy="${f(128 + 78 * Math.sin(a))}" r="${r}" fill="${i % 3 === 0 ? "#f0abfc" : "#a5f3fc"}" opacity="${i % 3 === 0 ? 0.95 : 0.6}"/>`;
  }).join("");
  const starfield = Array.from({ length: 40 }, (_, i) => {
    const x = 40 + ((i * 97) % 176), y = 40 + ((i * 61) % 176), r = (i % 5) / 4 + 0.4;
    return `<circle cx="${x}" cy="${y}" r="${f(r)}" fill="#fff" opacity="${f(0.25 + (i % 4) * 0.15)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img">
<defs>
  <linearGradient id="holo" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f5d0fe"/><stop offset=".2" stop-color="#67e8f9"/><stop offset=".4" stop-color="#fde68a"/>
    <stop offset=".6" stop-color="#f0abfc"/><stop offset=".8" stop-color="#93c5fd"/><stop offset="1" stop-color="#c4b5fd"/>
  </linearGradient>
  <linearGradient id="holoDark" x1="1" y1="1" x2="0" y2="0">
    <stop offset="0" stop-color="#4c1d95"/><stop offset=".5" stop-color="#0e7490"/><stop offset="1" stop-color="#86198f"/>
  </linearGradient>
  <radialGradient id="void" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#3b1d6e"/><stop offset=".6" stop-color="#140a2e"/><stop offset="1" stop-color="#05020f"/></radialGradient>
  <radialGradient id="aura" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e879f9" stop-opacity=".75"/><stop offset=".5" stop-color="#22d3ee" stop-opacity=".25"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></radialGradient>
  <linearGradient id="crystalL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5f3ff"/><stop offset=".5" stop-color="#c4b5fd"/><stop offset="1" stop-color="#6d28d9"/></linearGradient>
  <linearGradient id="crystalR" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cffafe"/><stop offset=".5" stop-color="#67e8f9"/><stop offset="1" stop-color="#0e7490"/></linearGradient>
  <radialGradient id="keyGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbeb"/><stop offset=".45" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
  <radialGradient id="gloss" cx=".5" cy="0" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#2e1065" flood-opacity=".55"/></filter>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <clipPath id="field"><circle cx="128" cy="128" r="95"/></clipPath>
</defs>
<g filter="url(#drop)">
  <circle cx="128" cy="128" r="121" fill="url(#holo)"/>
  <circle cx="128" cy="128" r="113" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-dasharray="1.5 6" stroke-linecap="round"/>
  <circle cx="128" cy="128" r="104" fill="url(#holoDark)"/>
  <circle cx="128" cy="128" r="96.5" fill="#05020f"/>
  <circle cx="128" cy="128" r="95" fill="url(#void)"/>
</g>
<g clip-path="url(#field)">
  ${starfield}
  <circle cx="128" cy="128" r="78" fill="none" stroke="#a5f3fc" stroke-opacity=".18" stroke-width="1"/>
  <circle cx="128" cy="128" r="62" fill="none" stroke="#f0abfc" stroke-opacity=".14" stroke-width="1" stroke-dasharray="2 5"/>
  ${orbit}
  <circle cx="128" cy="126" r="60" fill="url(#aura)"/>
  <g filter="url(#glow)">
    <path d="M128 64 L168 104 L150 176 L128 190 L106 176 L88 104 Z" fill="url(#crystalL)" stroke="#ede9fe" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M128 64 L168 104 L150 176 L128 190 Z" fill="url(#crystalR)" opacity=".85"/>
    <path d="M88 104 L128 116 L168 104 M128 116 L128 190 M106 176 L128 116 L150 176" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/>
    <path d="M128 64 L108 100 L128 116 Z" fill="#fff" opacity=".45"/>
  </g>
  <circle cx="128" cy="140" r="26" fill="url(#keyGlow)"/>
  <circle cx="128" cy="134" r="8.5" fill="#1e0b3a"/>
  <path d="M122.5 138 L133.5 138 L136 158 L120 158 Z" fill="#1e0b3a"/>
  <circle cx="128" cy="134" r="8.5" fill="none" stroke="#fde047" stroke-opacity=".8" stroke-width="1.2"/>
  <path d="M122.5 138 L120 158 L136 158 L133.5 138" fill="none" stroke="#fde047" stroke-opacity=".8" stroke-width="1.2"/>
  <ellipse cx="128" cy="62" rx="86" ry="46" fill="url(#gloss)"/>
</g>
<circle cx="128" cy="128" r="120" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>
<path d="M44 92 A90 90 0 0 1 92 44" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>
${sparkle(66, 58, 7, 0.95)}${sparkle(196, 196, 5, 0.8)}
</svg>
`;
}

// ------------------------------------------------------------------ write
mkdirSync(OUT, { recursive: true });
const ids = Object.keys(A);
for (const id of ids) writeFileSync(join(OUT, `${id}.svg`), A[id]);
console.log(`Wrote ${ids.length} medallions to ${OUT}`);

const SECRET_OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib", "accolades", "secret-art.generated.ts");
writeFileSync(
  SECRET_OUT,
  `// GENERATED by scripts/accolade-art.mjs — do not edit by hand.\n// Secret accolade artwork, served only through an authenticated route (never from public/).\nimport "server-only";\n\nexport const SECRET_ART: Record<string, string> = ${JSON.stringify({ enigma: enigmaMedal() })};\n`,
);
console.log("Wrote secret artwork module");
