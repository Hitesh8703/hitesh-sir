// Student identity card artwork (the approved "Series 01" designs).
// Pure, deterministic SVG generation — the same input always produces the same markup,
// so server and browser render identically. No external images.

export type CardClass = "bronze" | "silver" | "gold" | "diamond" | "mythic";
export const CARD_CLASSES: CardClass[] = ["bronze", "silver", "gold", "diamond", "mythic"];

export type Decorations = {
  subjectPips: boolean[]; // five subject accolades (Stats, Accounts, Macro, OB, Marketing)
  seals: number; // exceptional accolades held (0–3)
  flame: boolean; // a streak milestone
  trailblazer: boolean;
};

export type ClassStyle = {
  name: string;
  code: string;
  sweep: string;
  metal: [string, string, string, string, string, string];
  hi: string;
  lo: string;
  ink: string;
  base: [string, string];
  foil: "dots" | "lines" | "rays" | "facets" | "full";
  foilSize: string;
  foilRest: number;
  flash: string;
};

export const CLASS_STYLE: Record<CardClass, ClassStyle> = {
  bronze: { name: "BRONZE", code: "FORGE · MK I", sweep: "7s", metal: ["#2b1c10", "#a8642c", "#f2be86", "#c98544", "#5a3416", "#1c120a"], hi: "#f3c592", lo: "#a98a6c", ink: "#f6e6d4", base: ["#1d2024", "#0f1114"], foil: "dots", foilSize: "14px", foilRest: 0.22, flash: "#ffb36b" },
  silver: { name: "SILVER", code: "ARC · MK II", sweep: "5s", metal: ["#3c424a", "#9aa3ae", "#ffffff", "#d6dce4", "#6b737e", "#2a2e34"], hi: "#ffffff", lo: "#a3acb8", ink: "#f4f7fb", base: ["#262b33", "#12151a"], foil: "lines", foilSize: "6px", foilRest: 0.2, flash: "#e8f1ff" },
  gold: { name: "GOLD", code: "SOVEREIGN · MK III", sweep: "6s", metal: ["#3b2705", "#b9861f", "#fff3c4", "#f2c75c", "#7a5310", "#241703"], hi: "#ffe39a", lo: "#b79b62", ink: "#fff6dc", base: ["#141414", "#070707"], foil: "rays", foilSize: "100%", foilRest: 0.05, flash: "#ffd36e" },
  diamond: { name: "DIAMOND", code: "PRISM · MK IV", sweep: "4s", metal: ["#1b2a5e", "#5ab8ff", "#e9fbff", "#9be8ff", "#6c5cff", "#120f3a"], hi: "#dff8ff", lo: "#8fb3d9", ink: "#f2fbff", base: ["#0e1640", "#060818"], foil: "facets", foilSize: "100%", foilRest: 0.12, flash: "#9be8ff" },
  mythic: { name: "MYTHIC", code: "SINGULARITY · MK V", sweep: "3.5s", metal: ["#1a1a22", "#6b6f80", "#f4f5ff", "#b9bdd0", "#3b3e4c", "#0c0c12"], hi: "#ffffff", lo: "#a8acc4", ink: "#ffffff", base: ["#14121f", "#05040a"], foil: "full", foilSize: "100%", foilRest: 0.06, flash: "#e8b8ff" },
};

const W = 300;
const H = 420;
const f = (n: number) => n.toFixed(1);
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const shell = (d: number, c = 18) =>
  `M${c + d},${d} H${W - c - d} L${W - d},${c + d} V${H - c - d} L${W - c - d},${H - d} H${c + d} L${d},${H - c - d} V${c + d} Z`;
const core = () => `M78,62 H222 L246,86 V214 L222,238 H78 L54,214 V86 Z`;
const DECK = `M30,248 H270 L280,258 V344 L270,354 H30 L20,344 V258 Z`;

function defs(p: string, c: ClassStyle, cls: CardClass) {
  return `
    <linearGradient id="${p}-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.metal[0]}"/><stop offset=".22" stop-color="${c.metal[1]}"/><stop offset=".42" stop-color="${c.metal[2]}"/><stop offset=".58" stop-color="${c.metal[3]}"/><stop offset=".8" stop-color="${c.metal[4]}"/><stop offset="1" stop-color="${c.metal[5]}"/></linearGradient>
    <linearGradient id="${p}-metalV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.metal[2]}"/><stop offset=".35" stop-color="${c.metal[3]}"/><stop offset=".7" stop-color="${c.metal[4]}"/><stop offset="1" stop-color="${c.metal[1]}"/></linearGradient>
    <linearGradient id="${p}-base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.base[0]}"/><stop offset="1" stop-color="${c.base[1]}"/></linearGradient>
    <linearGradient id="${p}-holo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9"/><stop offset=".33" stop-color="#ffd36e"/><stop offset=".66" stop-color="#8affd1"/><stop offset="1" stop-color="#7aa8ff"/></linearGradient>
    <filter id="${p}-brush" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <clipPath id="${p}-clip"><path d="${shell(0)}"/></clipPath>
    <clipPath id="${p}-core"><path d="${core()}"/></clipPath>
    ${cls === "gold" ? `<pattern id="${p}-cf" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#0d0d0d"/><rect width="4" height="4" fill="#1b1b1b"/><rect x="4" y="4" width="4" height="4" fill="#1b1b1b"/><rect width="4" height="1" fill="#2a2a2a"/><rect x="4" y="4" width="4" height="1" fill="#2a2a2a"/></pattern>` : ""}
    ${cls === "mythic" ? `<radialGradient id="${p}-neb1" cx=".3" cy=".25" r=".6"><stop offset="0" stop-color="#7b3cff" stop-opacity=".55"/><stop offset="1" stop-color="#7b3cff" stop-opacity="0"/></radialGradient><radialGradient id="${p}-neb2" cx=".75" cy=".7" r=".55"><stop offset="0" stop-color="#00c2ff" stop-opacity=".35"/><stop offset="1" stop-color="#00c2ff" stop-opacity="0"/></radialGradient>` : ""}`;
}

function texture(p: string, cls: CardClass) {
  const rnd = seeded(1234567 + cls.length * 97);
  let s = "";
  if (cls === "bronze") {
    let hex = "";
    const r = 7, w = r * Math.sqrt(3);
    for (let y = 0, row = 0; y < H + r; y += r * 1.5, row++)
      for (let x = (row % 2) * w / 2; x < W + w; x += w) {
        const pts = [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i + Math.PI / 6; return `${f(x + r * 0.86 * Math.cos(a))},${f(y + r * 0.86 * Math.sin(a))}`; }).join(" ");
        hex += `<polygon points="${pts}"/>`;
      }
    s += `<g fill="#0b0c0e" stroke="#2f343b" stroke-width=".7" opacity=".9">${hex}</g><rect width="${W}" height="${H}" fill="url(#${p}-base)" opacity=".55"/>`;
  }
  if (cls === "silver") {
    let g = "";
    for (let i = 1; i < 60; i++) g += `<circle cx="150" cy="150" r="${f(i * 4.2)}" fill="none" stroke="${i % 2 ? "#5d6672" : "#3c434d"}" stroke-width=".55"/>`;
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; g += `<path d="M150,150 Q${f(150 + 120 * Math.cos(a + 0.35))},${f(150 + 120 * Math.sin(a + 0.35))} ${f(150 + 260 * Math.cos(a))},${f(150 + 260 * Math.sin(a))}" fill="none" stroke="#7d8794" stroke-width=".35" opacity=".55"/>`; }
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/><g opacity=".9">${g}</g>`;
  }
  if (cls === "gold") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-cf)"/>`;
    let rays = "";
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; rays += `<path d="M150,150 L${f(150 + 320 * Math.cos(a - 0.02))},${f(150 + 320 * Math.sin(a - 0.02))} L${f(150 + 320 * Math.cos(a + 0.02))},${f(150 + 320 * Math.sin(a + 0.02))} Z" fill="url(#${p}-metal)" opacity="${i % 2 ? 0.1 : 0.22}"/>`; }
    s += `<g>${rays}</g>`;
  }
  if (cls === "diamond") {
    const pts: [number, number][][] = [];
    const cols = 9, rows = 13;
    for (let y = 0; y <= rows; y++) { const r: [number, number][] = []; for (let x = 0; x <= cols; x++) r.push([x * W / cols + (x && x < cols ? (rnd() - 0.5) * 22 : 0), y * H / rows + (y && y < rows ? (rnd() - 0.5) * 22 : 0)]); pts.push(r); }
    let tri = "";
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const a = pts[y][x], b = pts[y][x + 1], c2 = pts[y + 1][x], d = pts[y + 1][x + 1];
      for (const t of [[a, b, d], [a, d, c2]]) tri += `<polygon points="${t.map((q) => q.map(f).join(",")).join(" ")}" fill="hsl(${f(215 + rnd() * 60)} 85% ${f(18 + rnd() * 34)}%)" fill-opacity="${f(0.35 + rnd() * 0.5)}" stroke="#bfe9ff" stroke-opacity=".28" stroke-width=".6"/>`;
    }
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/><g>${tri}</g>`;
  }
  if (cls === "mythic") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/><rect width="${W}" height="${H}" fill="url(#${p}-neb1)"/><rect width="${W}" height="${H}" fill="url(#${p}-neb2)"/>`;
    let circ = "";
    for (let i = 0; i < 46; i++) {
      let x = Math.round(rnd() * 20) * 15, y = Math.round(rnd() * 28) * 15;
      let d = `M${x},${y}`;
      for (let k = 0; k < 4; k++) { if (rnd() > 0.5) x += (rnd() > 0.5 ? 1 : -1) * 15 * (1 + Math.floor(rnd() * 3)); else y += (rnd() > 0.5 ? 1 : -1) * 15 * (1 + Math.floor(rnd() * 3)); d += ` L${x},${y}`; }
      circ += `<path d="${d}" fill="none" stroke="#3b3a55" stroke-width="1"/><circle cx="${x}" cy="${y}" r="1.6" fill="#55547a"/>`;
    }
    let tr = "";
    for (let i = 0; i < 7; i++) { const x = 30 + i * 40; tr += `<path class="hsc-trace" d="M${x},0 V${60 + i * 20} H${x + 30} V420" fill="none" stroke="url(#${p}-holo)" stroke-width="1.4" style="animation-delay:-${(i * 0.6).toFixed(1)}s"/>`; }
    s += `<g>${circ}</g><g>${tr}</g>`;
  }
  s += `<rect width="${W}" height="${H}" fill="#fff" filter="url(#${p}-brush)" opacity="${cls === "diamond" ? 0.25 : 0.55}"/>`;
  return s;
}

function emblem(p: string, cls: CardClass) {
  const cx = 150, cy = 152;
  if (cls === "bronze") {
    const hex = (r: number) => [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i; return `${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`; }).join(" ");
    return `<polygon points="${hex(58)}" fill="url(#${p}-metal)" stroke="#1c120a" stroke-width="2"/><polygon points="${hex(58)}" fill="url(#${p}-metalV)" opacity=".35"/><polygon points="${hex(50)}" fill="none" stroke="#f2be86" stroke-opacity=".5" stroke-width="1"/>
      ${[34, 29, 24, 19].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${i === 0 ? "#120c07" : "none"}" stroke="${i % 2 ? "#a8642c" : "#5a3416"}" stroke-width="2.4"/>`).join("")}
      <circle cx="${cx}" cy="${cy}" r="12" fill="#0b0705"/><circle cx="${cx - 4}" cy="${cy - 4}" r="3" fill="#f2be86" opacity=".5"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i + Math.PI / 6; return `<circle cx="${f(cx + 66 * Math.cos(a))}" cy="${f(cy + 66 * Math.sin(a))}" r="3.2" fill="url(#${p}-metal)" stroke="#1c120a"/>`; }).join("")}`;
  }
  if (cls === "silver") {
    let petals = "";
    for (let i = 0; i < 24; i++) petals += `<ellipse cx="${cx}" cy="${cy - 30}" rx="9" ry="30" transform="rotate(${i * 15} ${cx} ${cy})" fill="none" stroke="#e9edf2" stroke-opacity=".55" stroke-width=".8"/>`;
    let ticks = "";
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, l = i % 5 ? 3 : 7; ticks += `<line x1="${f(cx + 62 * Math.cos(a))}" y1="${f(cy + 62 * Math.sin(a))}" x2="${f(cx + (62 - l) * Math.cos(a))}" y2="${f(cy + (62 - l) * Math.sin(a))}" stroke="#d6dce4" stroke-width="${i % 5 ? 0.6 : 1.2}"/>`; }
    return `<circle cx="${cx}" cy="${cy}" r="66" fill="#11151b" stroke="url(#${p}-metal)" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="60" fill="none" stroke="#fff" stroke-opacity=".25"/>${petals}${ticks}<circle cx="${cx}" cy="${cy}" r="14" fill="url(#${p}-metal)" stroke="#2a2e34"/><circle cx="${cx}" cy="${cy}" r="4" fill="#2a2e34"/>`;
  }
  if (cls === "gold") {
    const dia = (r: number) => `${cx},${cy - r} ${f(cx + r * 0.78)},${cy} ${cx},${cy + r} ${f(cx - r * 0.78)},${cy}`;
    let rays = "";
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rays += `<line x1="${f(cx + 22 * Math.cos(a))}" y1="${f(cy + 22 * Math.sin(a))}" x2="${f(cx + 40 * Math.cos(a))}" y2="${f(cy + 40 * Math.sin(a))}" stroke="#f2c75c" stroke-width=".8" opacity=".7"/>`; }
    return `${[70, 56, 42, 28].map((r, i) => `<polygon points="${dia(r)}" fill="${i === 0 ? "#0b0b0b" : "none"}" stroke="url(#${p}-metal)" stroke-width="${i === 0 ? 4 : 2.2}"/>`).join("")}<polygon points="${dia(18)}" fill="url(#${p}-metal)" stroke="#3b2705"/><polygon points="${cx},${cy - 18} ${cx + 14},${cy} ${cx},${cy}" fill="#fff8d8" opacity=".55"/>${rays}`;
  }
  if (cls === "diamond") {
    const T = [cx, cy - 66], B = [cx, cy + 66], L = [cx - 48, cy], R = [cx + 48, cy], F = [cx - 10, cy + 12], K = [cx + 14, cy - 10];
    const face = (q: number[][], fill: string, op: number) => `<polygon points="${q.map((x) => x.join(",")).join(" ")}" fill="${fill}" fill-opacity="${op}" stroke="#e9fbff" stroke-opacity=".7" stroke-width=".8"/>`;
    return `<circle cx="${cx}" cy="${cy}" r="70" fill="#9be8ff" opacity=".08"/>${face([T, L, K], "#6c5cff", 0.55)}${face([T, K, R], "#9be8ff", 0.45)}${face([T, L, F], "#c9f3ff", 0.7)}${face([T, F, R], "#5ab8ff", 0.6)}${face([B, L, F], "#3b6dff", 0.7)}${face([B, F, R], "#7ad2ff", 0.55)}${face([B, L, K], "#2b2380", 0.35)}${face([B, K, R], "#4b8bff", 0.35)}<polygon points="${T.join(",")} ${T[0] - 12},${T[1] + 34} ${T[0] + 6},${T[1] + 30}" fill="#fff" opacity=".7"/>`;
  }
  return `<g class="hsc-pulse"><circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="url(#${p}-holo)" stroke-width="1.2" opacity=".7"/></g>
    <g class="hsc-orbit"><ellipse cx="${cx}" cy="${cy}" rx="70" ry="22" fill="none" stroke="#f4f5ff" stroke-opacity=".55" stroke-width="1"/><circle cx="${cx + 70}" cy="${cy}" r="2.6" fill="#fff"/></g>
    <g class="hsc-orbit hsc-rev"><ellipse cx="${cx}" cy="${cy}" rx="22" ry="70" fill="none" stroke="#ffd36e" stroke-opacity=".45" stroke-width="1"/><circle cx="${cx}" cy="${cy - 70}" r="2.2" fill="#ffd36e"/></g>
    <circle cx="${cx}" cy="${cy}" r="40" fill="url(#${p}-holo)" opacity=".85"/><circle cx="${cx}" cy="${cy}" r="33" fill="#05040a"/><circle cx="${cx}" cy="${cy}" r="33" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="24" fill="none" stroke="url(#${p}-holo)" stroke-opacity=".5" stroke-width="5"/>`;
}

function frame(p: string, cls: CardClass, serial: string, deco: Decorations) {
  const c = CLASS_STYLE[cls];
  let s = `
    <path d="${shell(0)}" fill="none" stroke="${c.metal[5]}" stroke-width="2"/>
    <path d="${shell(1.5)} ${shell(14, 14)}" fill="url(#${p}-metal)" fill-rule="evenodd"/>
    <path d="${shell(1.5)} ${shell(14, 14)}" fill="#fff" fill-rule="evenodd" filter="url(#${p}-brush)" opacity=".5"/>
    <path d="${shell(2.2)}" fill="none" stroke="${c.metal[2]}" stroke-opacity=".9" stroke-width=".9"/>
    <path d="${shell(13.5, 14)}" fill="none" stroke="${c.metal[5]}" stroke-width="2"/>
    <path d="${shell(15.5, 14)}" fill="none" stroke="${c.metal[2]}" stroke-opacity=".45" stroke-width=".7"/>
    <path d="${core()}" fill="rgba(0,0,0,.35)" stroke="url(#${p}-metal)" stroke-width="3"/>
    <path d="${core()}" fill="none" stroke="${c.metal[2]}" stroke-opacity=".35" stroke-width=".8" transform="translate(0,1.2)"/>
    <path d="${DECK}" fill="rgba(0,0,0,.42)" stroke="url(#${p}-metal)" stroke-width="1.4"/>
    <path d="M44,292 H256" stroke="${c.metal[2]}" stroke-opacity=".35" stroke-width=".6"/>
    <path d="M120,0 L128,8 H172 L180,0" fill="${c.metal[5]}"/><path d="M120,420 L128,412 H172 L180,420" fill="${c.metal[5]}"/>`;
  const mt = `HITESH SIR · ACADEMIC COLLECTIBLE · SERIES 01 · ${c.name} CLASS · ${c.code} · NO. HS-26-${serial} · `;
  s += `<path id="${p}-mt" d="${shell(8.2, 16)}" fill="none"/><text font-family="var(--font-card-mono), monospace" font-size="4.3" letter-spacing="1.1" fill="${c.metal[5]}" opacity=".85"><textPath href="#${p}-mt">${mt.repeat(4)}</textPath></text>`;
  if (cls === "bronze") {
    for (const [x, y] of [[26, 30], [274, 30], [26, 390], [274, 390], [26, 210], [274, 210]]) s += `<circle cx="${x}" cy="${y}" r="5" fill="url(#${p}-metal)" stroke="#1c120a" stroke-width="1"/><path d="M${x - 3},${y} H${x + 3} M${x},${y - 3} V${y + 3}" stroke="#1c120a" stroke-width="1.2"/>`;
    let hz = "";
    for (let i = 0; i < 18; i++) hz += `<path d="M${70 + i * 9},361 l6,0 l-6,8 l-6,0 Z" fill="${i % 2 ? "#e8a25c" : "#1a1410"}" opacity=".8"/>`;
    s += `<g>${hz}</g>`;
  }
  if (cls === "silver") {
    s += `<path d="${shell(19, 12)}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width=".5"/>`;
    for (const [x, y, r] of [[22, 22, 0], [278, 22, 90], [278, 398, 180], [22, 398, 270]]) s += `<path d="M0,0 h22 M0,0 v22 M4,4 h12 M4,4 v12" transform="translate(${x},${y}) rotate(${r})" stroke="#fff" stroke-width="1" fill="none"/>`;
  }
  if (cls === "gold") {
    for (const [x, y, r] of [[16, 16, 0], [284, 16, 90], [284, 404, 180], [16, 404, 270]]) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M0,0 h34 v4 h-30 v30 h-4 Z" fill="url(#${p}-metal)"/><path d="M8,8 h20 v3 h-17 v17 h-3 Z" fill="url(#${p}-metal)" opacity=".85"/><circle cx="16" cy="16" r="2.6" fill="#fff3c4"/></g>`;
    s += `<path d="M150,236 l10,10 -10,10 -10,-10 Z" fill="url(#${p}-metal)" stroke="#3b2705"/>`;
  }
  if (cls === "diamond") {
    for (let i = 0; i < 14; i++) { const y = 30 + i * 26; s += `<path d="M2,${y} L14,${y + 8} L14,${y + 20} L2,${y + 26} Z" fill="#e9fbff" fill-opacity="${f(0.08 + (i % 3) * 0.07)}"/><path d="M298,${y} L286,${y + 8} L286,${y + 20} L298,${y + 26} Z" fill="#9be8ff" fill-opacity="${f(0.08 + ((i + 1) % 3) * 0.07)}"/>`; }
    s += `<path d="${shell(1.5)}" fill="none" stroke="#ff7ad9" stroke-opacity=".35" stroke-width="1" transform="translate(-.8,0)"/><path d="${shell(1.5)}" fill="none" stroke="#8affd1" stroke-opacity=".35" stroke-width="1" transform="translate(.8,0)"/>`;
  }
  if (cls === "mythic") {
    for (const [x, y, r] of [[18, 18, 0], [282, 18, 90], [282, 402, 180], [18, 402, 270]]) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M0,0 C18,0 26,6 30,18 M0,0 C0,18 6,26 18,30" stroke="#f7d77a" stroke-width="1.6" fill="none"/><path d="M6,6 C16,6 20,10 22,18 M6,6 C6,16 10,20 18,22" stroke="#f7d77a" stroke-width=".8" fill="none" opacity=".8"/><circle cx="6" cy="6" r="2.4" fill="#fff3c4"/></g>`;
    s += `<path d="${shell(1.5)} ${shell(14, 14)}" fill="url(#${p}-holo)" fill-rule="evenodd" opacity=".28"/>`;
  }
  // Accolade ornaments: five subject pips, exceptional seals, streak flame, trailblazer tick.
  s += `<g>${deco.subjectPips.map((lit, i) => `<rect x="${118 + i * 14}" y="406" width="8" height="3" fill="${lit ? c.hi : c.metal[5]}" opacity="${lit ? 1 : 0.6}"/>`).join("")}</g>`;
  const sealAt: [number, number][] = [[38, 262], [262, 262], [150, 262]];
  for (let i = 0; i < Math.min(3, deco.seals); i++) {
    const [x, y] = sealAt[i];
    s += `<circle cx="${x}" cy="${y}" r="5.5" fill="none" stroke="#f7d77a" stroke-width="1"/><path d="M${x},${y - 3.5} l1,2.5 2.7,.2 -2,1.8 .6,2.6 -2.3,-1.4 -2.3,1.4 .6,-2.6 -2,-1.8 2.7,-.2 Z" fill="#f7d77a"/>`;
  }
  if (deco.flame) s += `<path d="M36,338 c0,-6 5,-7 4,-12 c4,3 6,7 5,11 c-1,4 -9,5 -9,1 Z" fill="#ff8a3d" opacity=".9"/>`;
  if (deco.trailblazer) s += `<g transform="translate(258,332)"><circle r="5" fill="none" stroke="${c.hi}" stroke-width=".9"/><path d="M0,-4 L1.5,0 L0,4 L-1.5,0 Z" fill="${c.hi}"/></g>`;
  return s;
}

/** Static layers (material base + emblem). `p` must be unique on the page. */
export function baseSvg(p: string, cls: CardClass) {
  const c = CLASS_STYLE[cls];
  return `<svg class="hsc-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${defs(p, c, cls)}</defs><g clip-path="url(#${p}-clip)">${texture(p, cls)}<g clip-path="url(#${p}-core)"><rect width="${W}" height="${H}" fill="rgba(0,0,0,.35)"/>${emblem(p, cls)}</g></g></svg>`;
}

/** Machined frame with engraved serial and the student's accolade ornaments. */
export function frameSvg(p: string, cls: CardClass, serial: string, deco: Decorations) {
  const c = CLASS_STYLE[cls];
  return `<svg class="hsc-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${defs(p + "f", c, cls)}</defs>${frame(p + "f", cls, serial, deco)}</svg>`;
}

export const FOIL_MASK: Record<ClassStyle["foil"], string> = {
  dots: "radial-gradient(circle, #000 1.4px, transparent 1.6px)",
  lines: "repeating-linear-gradient(0deg, #000 0 1px, transparent 1px 3px)",
  rays: "repeating-conic-gradient(from 0deg at 50% 36%, #000 0 2.2deg, transparent 2.2deg 7.5deg)",
  facets: "linear-gradient(60deg, #000 25%, transparent 25% 50%, #000 50% 75%, transparent 75%)",
  full: "linear-gradient(#000, #000)",
};

export const FRAME_MASK = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 420' preserveAspectRatio='none'><path fill-rule='evenodd' d='${shell(0)} ${shell(14, 14)}'/><path d='${core()}' fill='none' stroke='black' stroke-width='4'/><path d='${DECK}' fill='none' stroke='black' stroke-width='3'/></svg>`,
)}")`;

export const formatSerial = (n: number) => String(n).padStart(4, "0");

export function classFor(distinct: number, thresholds: { class: CardClass; min_distinct: number; sort_order: number }[]): CardClass {
  const sorted = [...thresholds].sort((a, b) => b.sort_order - a.sort_order);
  return sorted.find((t) => distinct >= t.min_distinct)?.class ?? "bronze";
}
