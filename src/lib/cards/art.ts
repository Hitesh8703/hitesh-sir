// Student identity card artwork ("Series 01", eleven classes).
// Pure, deterministic SVG generation — the same input always produces the same markup,
// so server and browser render identically. No external images, no illustrations:
// every class is built from its own materials, geometry and engraving, and each class
// adds architecture on top of everything below it (see `architecture`).

export type CardClass =
  | "bronze" | "silver" | "gold" | "diamond" | "mythic"
  | "obsidian" | "celestial" | "ethereal" | "divine" | "transcendent" | "apex";
export const CARD_CLASSES: CardClass[] = [
  "bronze", "silver", "gold", "diamond", "mythic",
  "obsidian", "celestial", "ethereal", "divine", "transcendent", "apex",
];
export const isCardClass = (v: unknown): v is CardClass => typeof v === "string" && (CARD_CLASSES as string[]).includes(v);
/** 1 (Bronze) … 11 (Apex). */
export const tierOf = (cls: CardClass) => CARD_CLASSES.indexOf(cls) + 1;

export type Decorations = {
  subjectPips: boolean[]; // five subject accolades (Stats, Accounts, Macro, OB, Marketing)
  seals: number; // exceptional accolades held (0–3)
  flame: boolean; // a streak milestone
  trailblazer: boolean;
};

export type Foil = "dots" | "lines" | "rays" | "facets" | "full" | "shards" | "stars" | "nacre" | "guilloche" | "prism" | "apex";
/**
 * Extra animated layers drawn by the card component. Each class above Mythic adds layers the
 * class below does not have, so every evolution brings new light, not just new colours.
 */
export type FxLayer =
  | "halo" | "aurora" | "spectral" | "radiance" | "glass" | "sweep2"
  | "rim" // light running around the frame
  | "energy" // pulses travelling outward from the emblem through the material
  | "caustic" // pools of coloured light drifting under the surface
  | "comet" // shooting light crossing the card
  | "flare" // a star glint breathing on the emblem
  | "aura"; // light around the card's edge (Apex only)

/** How the class name is lettered: its own metal or light, never another class's. */
export type TitleTheme = {
  /** Text fill (a CSS gradient whose first and last colours match, so the sheen loops cleanly). */
  fill: string;
  glow: string;
  glow2: string;
  /** Seconds for one pass of the moving sheen; 0 keeps the lettering still. */
  live: number;
};

export type ClassStyle = {
  name: string;
  code: string;
  sweep: string;
  metal: [string, string, string, string, string, string];
  hi: string;
  lo: string;
  ink: string;
  accent: string;
  base: [string, string];
  foil: Foil;
  foilSize: string;
  foilRest: number;
  flash: string;
  fx: FxLayer[];
  particles: { n: number; hues: number[]; light: number; speed: number } | null;
  title: TitleTheme;
  /** Colours of the holographic foil (the original rainbow when absent). */
  foilGrad?: string;
  /** Colours for the class's own effect layers (`--rim`, `--energy`, `--cau1` …). */
  vars?: Record<string, string>;
};

const RAINBOW = "#ff7ad9, #ffd36e 20%, #8affd1 40%, #7aa8ff 60%, #e47aff 80%, #ff7ad9";

export const CLASS_STYLE: Record<CardClass, ClassStyle> = {
  bronze: {
    name: "BRONZE", code: "FORGE · MK I", sweep: "7s", metal: ["#2b1c10", "#a8642c", "#f2be86", "#c98544", "#5a3416", "#1c120a"], hi: "#f3c592", lo: "#a98a6c", ink: "#f6e6d4", accent: "#8d96a3", base: ["#1d2024", "#0f1114"], foil: "dots", foilSize: "14px", foilRest: 0.2, flash: "#ffb36b", fx: [], particles: null,
    title: { fill: "linear-gradient(100deg, #c98544, #ffd9b0 45%, #f2be86 55%, #c98544)", glow: "rgba(242,170,100,.35)", glow2: "rgba(0,0,0,0)", live: 0 },
  },
  silver: {
    name: "SILVER", code: "ARC · MK II", sweep: "5s", metal: ["#3c424a", "#9aa3ae", "#ffffff", "#d6dce4", "#6b737e", "#2a2e34"], hi: "#ffffff", lo: "#a3acb8", ink: "#f4f7fb", accent: "#cfe3ff", base: ["#262b33", "#12151a"], foil: "lines", foilSize: "6px", foilRest: 0.2, flash: "#e8f1ff", fx: [], particles: null,
    title: { fill: "linear-gradient(100deg, #aeb6c2, #ffffff 45%, #e4e9f0 55%, #aeb6c2)", glow: "rgba(214,226,255,.5)", glow2: "rgba(0,0,0,0)", live: 0 },
  },
  gold: {
    name: "GOLD", code: "SOVEREIGN · MK III", sweep: "6s", metal: ["#3b2705", "#b9861f", "#fff3c4", "#f2c75c", "#7a5310", "#241703"], hi: "#ffe39a", lo: "#b79b62", ink: "#fff6dc", accent: "#f2c75c", base: ["#141414", "#070707"], foil: "rays", foilSize: "100%", foilRest: 0.05, flash: "#ffd36e", fx: [], particles: null,
    title: { fill: "linear-gradient(100deg, #d9a93a, #fff3c4 45%, #ffe08a 55%, #d9a93a)", glow: "rgba(255,190,60,.6)", glow2: "rgba(0,0,0,0)", live: 0 },
  },
  diamond: {
    name: "DIAMOND", code: "PRISM · MK IV", sweep: "4s", metal: ["#1b2a5e", "#5ab8ff", "#e9fbff", "#9be8ff", "#6c5cff", "#120f3a"], hi: "#dff8ff", lo: "#8fb3d9", ink: "#f2fbff", accent: "#9be8ff", base: ["#0e1640", "#060818"], foil: "facets", foilSize: "100%", foilRest: 0.12, flash: "#9be8ff", fx: [], particles: { n: 30, hues: [190, 210, 260], light: 85, speed: 1 },
    title: { fill: "linear-gradient(100deg, #9be8ff, #ffffff 30%, #c9f3ff 50%, #8fb8ff 70%, #c5b6ff 85%, #9be8ff)", glow: "rgba(120,215,255,.7)", glow2: "rgba(0,0,0,0)", live: 8 },
  },
  mythic: {
    name: "MYTHIC", code: "SINGULARITY · MK V", sweep: "3.5s", metal: ["#1a1a22", "#6b6f80", "#f4f5ff", "#b9bdd0", "#3b3e4c", "#0c0c12"], hi: "#ffffff", lo: "#a8acc4", ink: "#ffffff", accent: "#e8b8ff", base: ["#14121f", "#05040a"], foil: "full", foilSize: "100%", foilRest: 0.06, flash: "#e8b8ff", fx: ["halo"], particles: { n: 46, hues: [320, 45, 160, 220, 280], light: 85, speed: 1 },
    title: { fill: `linear-gradient(100deg, ${RAINBOW})`, glow: "rgba(232,170,255,.75)", glow2: "rgba(138,255,209,.3)", live: 6 },
  },
  obsidian: {
    // Black volcanic glass: an oil-slick sheen over polished black, molten crimson in the fractures.
    name: "OBSIDIAN", code: "VOLCANIC · MK VI", sweep: "5s", metal: ["#020203", "#1b1c22", "#aeb2be", "#3f4250", "#0f1015", "#000000"], hi: "#ff9aa5", lo: "#a3959a", ink: "#fff1f2", accent: "#ff2e4a", base: ["#0e0a0c", "#020102"], foil: "shards", foilSize: "100%", foilRest: 0.1, flash: "#ff2e4a", fx: ["halo", "energy", "rim", "glass"], particles: { n: 44, hues: [352, 8, 18, 280], light: 64, speed: 1.3 },
    title: { fill: "linear-gradient(100deg, #7b7f8c, #d9dce4 12%, #ffffff 18%, #6a6e7a 28%, #ff4d63 42%, #b07bff 56%, #46e3c8 68%, #ffc9cf 78%, #7b7f8c 90%, #7b7f8c)", glow: "rgba(255,30,60,.9)", glow2: "rgba(150,90,255,.45)", live: 5 },
    foilGrad: "repeating-linear-gradient(115deg, #ff2e4a 0%, #a02bff 6%, #2fd9c2 12%, #ffcf6e 18%, #ff5a8a 24%, #ff2e4a 30%)",
    vars: { "--energy": "rgba(255,46,74,.95)", "--energy-mask": "repeating-conic-gradient(from 7deg at 50% 32.3%, #000 0 .8deg, transparent .8deg 9deg, #000 9deg 9.5deg, transparent 9.5deg 17deg)", "--rim": "conic-gradient(from 0deg, transparent 0 62%, rgba(255,46,74,.2) 72%, #ff2e4a 82%, #fff 85%, transparent 88%)", "--rim-time": "7s" },
  },
  celestial: {
    // Midnight-anodised steel holding a living night sky.
    name: "CELESTIAL", code: "AURORA · MK VII", sweep: "5.5s", metal: ["#08112e", "#3f63b8", "#eef5ff", "#8fb4ee", "#1d2f66", "#040817"], hi: "#bfe0ff", lo: "#93a7c6", ink: "#f3f8ff", accent: "#4f8dff", base: ["#081640", "#02040e"], foil: "stars", foilSize: "11px", foilRest: 0.2, flash: "#7fd4ff", fx: ["aurora", "halo", "rim", "comet", "glass"], particles: { n: 64, hues: [200, 215, 170, 265], light: 88, speed: 0.55 },
    title: { fill: "linear-gradient(100deg, #e6f2ff, #9fd0ff 16%, #4f8dff 32%, #6affc8 50%, #b18cff 68%, #ffffff 84%, #e6f2ff)", glow: "rgba(79,141,255,.9)", glow2: "rgba(106,255,200,.45)", live: 6 },
    foilGrad: "repeating-linear-gradient(115deg, #7fd4ff 0%, #4f8dff 6%, #6affc8 12%, #b18cff 18%, #ffffff 24%, #7fd4ff 30%)",
    vars: { "--rim": "conic-gradient(from 0deg, transparent 0 58%, rgba(106,255,200,.25) 68%, #6affc8 76%, #fff 79%, transparent 82%)", "--rim2": "conic-gradient(from 180deg, transparent 0 66%, rgba(177,140,255,.3) 74%, #b18cff 80%, transparent 84%)", "--rim-time": "9s", "--comet": "#cfe9ff" },
  },
  ethereal: {
    // Mother-of-pearl and opal glass: light pools shift colour under the surface.
    name: "ETHEREAL", code: "OPALINE · MK VIII", sweep: "6s", metal: ["#3b2f4d", "#d7b8de", "#ffffff", "#bfeee2", "#9c86c4", "#241c33"], hi: "#ffe0f6", lo: "#b6abc4", ink: "#fffaff", accent: "#ffc8ea", base: ["#2e2646", "#100c1a"], foil: "nacre", foilSize: "100%", foilRest: 0.18, flash: "#f5d9ff", fx: ["spectral", "caustic", "glass", "halo", "rim"], particles: { n: 52, hues: [300, 170, 255, 25], light: 90, speed: 0.5 },
    title: { fill: "linear-gradient(100deg, #ffe6f6, #ffb8e4 16%, #b8ffec 34%, #d4c4ff 52%, #ffd9b4 70%, #ffffff 85%, #ffe6f6)", glow: "rgba(255,150,225,.8)", glow2: "rgba(120,255,220,.5)", live: 7 },
    foilGrad: "repeating-linear-gradient(115deg, #ffc8e8 0%, #c8fff0 7%, #d9ccff 14%, #ffe2c4 21%, #c8e4ff 26%, #ffc8e8 30%)",
    vars: { "--rim": "conic-gradient(from 0deg, transparent 0 55%, rgba(255,200,232,.3) 66%, #ffd9f2 74%, #fff 77%, rgba(200,255,240,.6) 80%, transparent 85%)", "--rim-time": "11s", "--cau1": "rgba(255,170,225,.55)", "--cau2": "rgba(140,255,225,.5)", "--cau3": "rgba(190,170,255,.5)" },
  },
  divine: {
    // White gold and ivory under a turning sun.
    name: "DIVINE", code: "RADIANT · MK IX", sweep: "4.5s", metal: ["#3a2908", "#d8b260", "#fffbea", "#f3d991", "#9a7428", "#211604"], hi: "#ffeab0", lo: "#c4b48a", ink: "#fffaf0", accent: "#ffe39a", base: ["#1d1a13", "#080705"], foil: "guilloche", foilSize: "100%", foilRest: 0.12, flash: "#fff0c0", fx: ["radiance", "halo", "caustic", "rim", "flare", "sweep2", "glass"], particles: { n: 48, hues: [44, 50, 38], light: 82, speed: 0.6 },
    title: { fill: "linear-gradient(100deg, #d6ad52, #fff6d6 16%, #ffffff 24%, #f2d58a 38%, #c69a3e 56%, #fffbe8 74%, #e8edf5 86%, #d6ad52)", glow: "rgba(255,205,100,.95)", glow2: "rgba(255,250,225,.6)", live: 4.5 },
    foilGrad: "repeating-linear-gradient(115deg, #fff0c0 0%, #ffd36e 7%, #ffffff 13%, #e8edf5 19%, #f2c75c 25%, #fff0c0 30%)",
    vars: { "--rim": "conic-gradient(from 0deg, transparent 0 60%, rgba(255,227,154,.3) 70%, #ffe39a 80%, #fff 83%, transparent 87%)", "--rim2": "conic-gradient(from 180deg, transparent 0 60%, rgba(255,227,154,.3) 70%, #ffe39a 80%, #fff 83%, transparent 87%)", "--rim-time": "8s", "--cau1": "rgba(255,214,120,.45)", "--cau2": "rgba(255,250,230,.4)", "--cau3": "rgba(232,237,245,.35)", "--flare": "#fff4d2" },
  },
  transcendent: {
    // Living prism: every colour at once, moving through glass.
    name: "TRANSCENDENT", code: "ASCENSION · MK X", sweep: "4s", metal: ["#171b38", "#4f6fd6", "#f6dcff", "#7fe3d0", "#b0569c", "#0e1024"], hi: "#efe6ff", lo: "#a2a6cf", ink: "#fbf8ff", accent: "#8ff0dc", base: ["#0c0f22", "#03040b"], foil: "prism", foilSize: "22px", foilRest: 0.15, flash: "#c7a8ff", fx: ["halo", "spectral", "caustic", "energy", "rim", "flare", "glass", "sweep2"], particles: { n: 60, hues: [190, 260, 320, 160, 45], light: 84, speed: 0.9 },
    title: { fill: "linear-gradient(100deg, #7af0ff, #8f9bff 16%, #ff9be4 33%, #ffe08a 50%, #9bffcf 66%, #c7a8ff 83%, #7af0ff)", glow: "rgba(190,150,255,.95)", glow2: "rgba(120,240,215,.6)", live: 3.5 },
    foilGrad: "repeating-linear-gradient(115deg, #7af0ff 0%, #8f9bff 5%, #ff9be4 10%, #ffe08a 15%, #9bffcf 20%, #c7a8ff 25%, #7af0ff 30%)",
    vars: { "--rim": `conic-gradient(from 0deg, ${RAINBOW})`, "--rim-op": ".55", "--rim2": "conic-gradient(from 90deg, transparent 0 70%, #fff 80%, transparent 84%)", "--rim-time": "6s", "--energy": "rgba(199,168,255,.85)", "--energy-mask": "repeating-conic-gradient(from 0deg at 50% 32.3%, #000 0 .6deg, transparent .6deg 6deg)", "--cau1": "rgba(122,240,255,.45)", "--cau2": "rgba(255,155,228,.45)", "--cau3": "rgba(255,224,138,.4)", "--flare": "#f6dcff" },
  },
  apex: {
    // Black chrome, yellow gold and a prismatic crown: the final class.
    name: "APEX", code: "ZENITH · MK XI", sweep: "3.5s", metal: ["#000000", "#3b3426", "#fff4cf", "#d9b25a", "#17140e", "#000000"], hi: "#ffe7a3", lo: "#b3ad9c", ink: "#ffffff", accent: "#d9b25a", base: ["#09090b", "#000000"], foil: "apex", foilSize: "100%", foilRest: 0.1, flash: "#ffe7a3", fx: ["aura", "radiance", "halo", "caustic", "energy", "rim", "flare", "comet", "glass", "sweep2"], particles: { n: 70, hues: [44, 48, 200, 300, 160], light: 84, speed: 0.7 },
    title: { fill: "linear-gradient(100deg, #c99a3a, #fff1c2 12%, #ffffff 18%, #e6c46a 28%, #9fe8ff 42%, #ff9be4 50%, #ffe08a 58%, #f8f8fb 70%, #d9b25a 84%, #c99a3a)", glow: "rgba(255,200,80,1)", glow2: "rgba(255,255,255,.65)", live: 3.2 },
    foilGrad: "repeating-linear-gradient(115deg, #ffe08a 0%, #fff1c2 5%, #7af0ff 11%, #ff9be4 17%, #d9b25a 23%, #ffe08a 30%)",
    vars: { "--rim": "conic-gradient(from 0deg, transparent 0 56%, rgba(217,178,90,.35) 68%, #ffe08a 78%, #fff 81%, transparent 85%)", "--rim2": "conic-gradient(from 180deg, transparent 0 62%, rgba(122,240,255,.35) 72%, #ff9be4 78%, #fff 80%, transparent 84%)", "--rim-time": "6.5s", "--energy": "rgba(255,224,150,.9)", "--energy-mask": "repeating-conic-gradient(from 0deg at 50% 32.3%, #000 0 .9deg, transparent .9deg 7.5deg)", "--cau1": "rgba(255,214,120,.4)", "--cau2": "rgba(122,240,255,.32)", "--cau3": "rgba(255,155,228,.3)", "--flare": "#fff1c2", "--comet": "#fff1c2" },
  },
};

const W = 300;
const H = 470;
const CX = 150;
const CY = 152;
const f = (n: number) => n.toFixed(1);
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const polar = (r: number, a: number, cx = CX, cy = CY) => `${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`;
const ring = (n: number, r: number, off = 0) => Array.from({ length: n }, (_, i) => polar(r, (i / n) * Math.PI * 2 + off)).join(" ");
/** n-point star: alternating outer R and inner r radii. */
const star = (n: number, R: number, r: number, off = -Math.PI / 2, cx = CX, cy = CY) =>
  Array.from({ length: n * 2 }, (_, i) => polar(i % 2 ? r : R, (i / (n * 2)) * Math.PI * 2 + off, cx, cy)).join(" ");

export const shell = (d: number, c = 18) =>
  `M${c + d},${d} H${W - c - d} L${W - d},${c + d} V${H - c - d} L${W - c - d},${H - d} H${c + d} L${d},${H - c - d} V${c + d} Z`;
const core = () => `M78,62 H222 L246,86 V214 L222,238 H78 L54,214 V86 Z`;
const DECK = `M30,248 H270 L280,258 V394 L270,404 H30 L20,394 V258 Z`;
const CORNERS: [number, number, number][] = [[0, 0, 0], [W, 0, 90], [W, H, 180], [0, H, 270]];

function defs(p: string, c: ClassStyle, cls: CardClass) {
  const t = tierOf(cls);
  return `
    <linearGradient id="${p}-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.metal[0]}"/><stop offset=".22" stop-color="${c.metal[1]}"/><stop offset=".42" stop-color="${c.metal[2]}"/><stop offset=".58" stop-color="${c.metal[3]}"/><stop offset=".8" stop-color="${c.metal[4]}"/><stop offset="1" stop-color="${c.metal[5]}"/></linearGradient>
    <linearGradient id="${p}-metalV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.metal[2]}"/><stop offset=".35" stop-color="${c.metal[3]}"/><stop offset=".7" stop-color="${c.metal[4]}"/><stop offset="1" stop-color="${c.metal[1]}"/></linearGradient>
    <linearGradient id="${p}-base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.base[0]}"/><stop offset="1" stop-color="${c.base[1]}"/></linearGradient>
    <linearGradient id="${p}-holo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9"/><stop offset=".33" stop-color="#ffd36e"/><stop offset=".66" stop-color="#8affd1"/><stop offset="1" stop-color="#7aa8ff"/></linearGradient>
    <filter id="${p}-brush" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <clipPath id="${p}-clip"><path d="${shell(0)}"/></clipPath>
    <clipPath id="${p}-core"><path d="${core()}"/></clipPath>
    ${t >= 6 ? `<linearGradient id="${p}-acc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.accent}" stop-opacity=".25"/><stop offset=".5" stop-color="${c.accent}"/><stop offset="1" stop-color="${c.accent}" stop-opacity=".25"/></linearGradient>` : ""}
    ${t >= 9 ? `<linearGradient id="${p}-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a3d0a"/><stop offset=".3" stop-color="#c99a3a"/><stop offset=".5" stop-color="#fff1c2"/><stop offset=".7" stop-color="#e2b65a"/><stop offset="1" stop-color="#6e4b0e"/></linearGradient><linearGradient id="${p}-plat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5e6573"/><stop offset=".35" stop-color="#d9dee7"/><stop offset=".5" stop-color="#ffffff"/><stop offset=".7" stop-color="#bfc6d2"/><stop offset="1" stop-color="#4a505c"/></linearGradient>` : ""}
    ${t >= 7 ? `<linearGradient id="${p}-prism" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7af0ff"/><stop offset=".2" stop-color="#8f9bff"/><stop offset=".4" stop-color="#ff9be4"/><stop offset=".6" stop-color="#ffe08a"/><stop offset=".8" stop-color="#9bffcf"/><stop offset="1" stop-color="#7af0ff"/></linearGradient>` : ""}
    ${cls === "gold" ? `<pattern id="${p}-cf" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#0d0d0d"/><rect width="4" height="4" fill="#1b1b1b"/><rect x="4" y="4" width="4" height="4" fill="#1b1b1b"/><rect width="4" height="1" fill="#2a2a2a"/><rect x="4" y="4" width="4" height="1" fill="#2a2a2a"/></pattern>` : ""}
    ${cls === "apex" ? `<pattern id="${p}-cf" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#050506"/><rect width="3" height="3" fill="#111114"/><rect x="3" y="3" width="3" height="3" fill="#111114"/><rect width="3" height=".7" fill="#22232a"/><rect x="3" y="3" width="3" height=".7" fill="#22232a"/></pattern>` : ""}
    ${cls === "mythic" ? `<radialGradient id="${p}-neb1" cx=".3" cy=".25" r=".6"><stop offset="0" stop-color="#7b3cff" stop-opacity=".55"/><stop offset="1" stop-color="#7b3cff" stop-opacity="0"/></radialGradient><radialGradient id="${p}-neb2" cx=".75" cy=".7" r=".55"><stop offset="0" stop-color="#00c2ff" stop-opacity=".35"/><stop offset="1" stop-color="#00c2ff" stop-opacity="0"/></radialGradient>` : ""}
    ${cls === "obsidian" ? `<radialGradient id="${p}-ember" cx=".5" cy=".36" r=".55"><stop offset="0" stop-color="#e01e37" stop-opacity=".38"/><stop offset=".6" stop-color="#5a0614" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><radialGradient id="${p}-gem" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="#ffd0d5"/><stop offset=".25" stop-color="#ff3b4f"/><stop offset=".7" stop-color="#8a0618"/><stop offset="1" stop-color="#2a0207"/></radialGradient>` : ""}
    ${cls === "celestial" ? `<radialGradient id="${p}-neb1" cx=".5" cy=".34" r=".62"><stop offset="0" stop-color="#2f6bff" stop-opacity=".45"/><stop offset="1" stop-color="#2f6bff" stop-opacity="0"/></radialGradient><radialGradient id="${p}-neb2" cx=".2" cy=".85" r=".5"><stop offset="0" stop-color="#7b5cff" stop-opacity=".28"/><stop offset="1" stop-color="#7b5cff" stop-opacity="0"/></radialGradient><linearGradient id="${p}-aur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6affc8" stop-opacity="0"/><stop offset=".3" stop-color="#6affc8"/><stop offset=".6" stop-color="#4f8dff"/><stop offset=".85" stop-color="#b18cff"/><stop offset="1" stop-color="#b18cff" stop-opacity="0"/></linearGradient><radialGradient id="${p}-star" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#bfe6ff"/><stop offset="1" stop-color="#4f8dff" stop-opacity="0"/></radialGradient>` : ""}
    ${cls === "ethereal" ? `<linearGradient id="${p}-nacre" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffc8e8"/><stop offset=".3" stop-color="#c8fff0"/><stop offset=".6" stop-color="#d9ccff"/><stop offset="1" stop-color="#ffe2c4"/></linearGradient><radialGradient id="${p}-pearl" cx=".36" cy=".32" r=".72"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#f4ecf8"/><stop offset=".7" stop-color="#c9bdd6"/><stop offset="1" stop-color="#7d7290"/></radialGradient><radialGradient id="${p}-veil" cx=".5" cy=".36" r=".6"><stop offset="0" stop-color="#ffd9f2" stop-opacity=".42"/><stop offset=".55" stop-color="#c8fff0" stop-opacity=".12"/><stop offset="1" stop-color="#d9ccff" stop-opacity="0"/></radialGradient>` : ""}
    ${cls === "divine" ? `<radialGradient id="${p}-glory" cx=".5" cy=".36" r=".6"><stop offset="0" stop-color="#fff3cc" stop-opacity=".42"/><stop offset=".5" stop-color="#e9d9a6" stop-opacity=".12"/><stop offset="1" stop-color="#e9d9a6" stop-opacity="0"/></radialGradient>` : ""}
    ${cls === "transcendent" ? `<radialGradient id="${p}-core2" cx=".5" cy=".36" r=".6"><stop offset="0" stop-color="#9b7bff" stop-opacity=".4"/><stop offset=".6" stop-color="#2bd4c0" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` : ""}
    ${cls === "apex" ? `<radialGradient id="${p}-crown" cx=".5" cy=".36" r=".55"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".3"/><stop offset=".55" stop-color="#9aa6c8" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` : ""}`;
}

/** Rose-engine engraving (guilloché) centred on the emblem. */
function guilloche(rings: number, from: number, step: number, petals: number, amp: number, stroke: string, op: number, width = 0.45) {
  let s = "";
  for (let k = 0; k < rings; k++) {
    const R = from + k * step;
    const ph = k * 0.22;
    const pts: string[] = [];
    const n = 96;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push(polar(R + amp * Math.sin(petals * a + ph), a));
    }
    s += `<polygon points="${pts.join(" ")}"/>`;
  }
  return `<g fill="none" stroke="${stroke}" stroke-opacity="${op}" stroke-width="${width}">${s}</g>`;
}

function texture(p: string, cls: CardClass) {
  const rnd = seeded(1234567 + cls.length * 97 + tierOf(cls) * 13);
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
    // Dark-titanium side plates with brushed grain.
    s += `<path d="M14,40 H46 V380 H14 Z M254,40 H286 V380 H254 Z" fill="#1a1d22" opacity=".85"/><path d="M46,40 V380 M254,40 V380" stroke="#8d96a3" stroke-opacity=".35" stroke-width=".8"/>`;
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
    for (let i = 0; i < 7; i++) { const x = 30 + i * 40; tr += `<path class="hsc-trace" d="M${x},0 V${60 + i * 20} H${x + 30} V470" fill="none" stroke="url(#${p}-holo)" stroke-width="1.4" style="animation-delay:-${(i * 0.6).toFixed(1)}s"/>`; }
    // Second holographic plane: a fine reflective lattice above the circuitry.
    let lat = "";
    for (let i = -8; i < 30; i++) lat += `<path d="M${i * 15},0 L${i * 15 + 210},470" />`;
    s += `<g>${circ}</g><g fill="none" stroke="url(#${p}-holo)" stroke-width=".35" opacity=".22">${lat}</g><g>${tr}</g>`;
  }
  if (cls === "obsidian") {
    // Volcanic glass fractured outward from the core: sharp conchoidal shards.
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/>`;
    const n = 26;
    const angles = Array.from({ length: n }, (_, i) => (i + 0.25 + rnd() * 0.5) / n * Math.PI * 2);
    const radii = [0, 46, 92, 140, 200, 270, 360];
    const pt = (i: number, k: number) => {
      const a = angles[(i + n) % n] + (k ? (rnd() - 0.5) * 0.06 : 0);
      const r = radii[k] * (k ? 0.88 + rnd() * 0.24 : 1);
      return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as [number, number];
    };
    const grid = radii.map((_, k) => angles.map((__, i) => pt(i, k)));
    let shards = "", glints = "";
    for (let k = 0; k < radii.length - 1; k++)
      for (let i = 0; i < n; i++) {
        const a = grid[k][i], b = grid[k][(i + 1) % n], c2 = grid[k + 1][(i + 1) % n], d = grid[k + 1][i];
        const tri = rnd() > 0.45 ? [[a, b, c2], [a, c2, d]] : [[a, b, d], [b, c2, d]];
        for (const t of tri) {
          const l = 2 + rnd() * 8;
          shards += `<polygon points="${t.map((q) => q.map(f).join(",")).join(" ")}" fill="hsl(${f(345 + rnd() * 15)} ${f(12 + rnd() * 22)}% ${f(l)}%)" stroke="#ff3b4f" stroke-opacity="${f(0.08 + rnd() * 0.3)}" stroke-width=".55"/>`;
          if (rnd() > 0.82) shards += `<polygon points="${t.map((q) => q.map(f).join(",")).join(" ")}" fill="#ffffff" opacity="${f(0.03 + rnd() * 0.06)}"/>`;
        }
        if (k > 0 && rnd() > 0.78) glints += `<path class="hsc-glint" d="M${f(a[0])},${f(a[1])} L${f(d[0])},${f(d[1])}" style="animation-delay:-${f(rnd() * 6)}s"/>`;
      }
    s += `<g>${shards}</g><rect width="${W}" height="${H}" fill="url(#${p}-ember)"/><g fill="none" stroke="#ff4a5e" stroke-width="1.1">${glints}</g>`;
  }
  if (cls === "celestial") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/><rect width="${W}" height="${H}" fill="url(#${p}-neb1)"/><rect width="${W}" height="${H}" fill="url(#${p}-neb2)"/>`;
    // Celestial coordinate grid (meridians and parallels) around the emblem.
    let grid = "";
    for (let i = 1; i <= 9; i++) grid += `<ellipse cx="${CX}" cy="${CY}" rx="${f(i * 26)}" ry="${f(250)}"/>`;
    for (let i = 1; i <= 8; i++) grid += `<ellipse cx="${CX}" cy="${CY}" rx="${f(260)}" ry="${f(i * 28)}"/>`;
    s += `<g fill="none" stroke="#8fb8ff" stroke-opacity=".1" stroke-width=".5">${grid}</g>`;
    // Aurora ribbons.
    for (let b = 0; b < 3; b++) {
      const y0 = 40 + b * 46, amp = 16 + b * 6, ph = b * 1.7, th = 26 - b * 5;
      let top = "", bot = "";
      for (let x = -20; x <= 320; x += 10) {
        const y = y0 + amp * Math.sin(x / 48 + ph);
        top += `${x === -20 ? "M" : "L"}${x},${f(y)} `;
        bot = `L${x},${f(y + th + 8 * Math.sin(x / 30 + ph))} ` + bot;
      }
      s += `<path d="${top}${bot}Z" fill="url(#${p}-aur)" opacity="${f(0.2 - b * 0.04)}"/>`;
    }
    // Starfield with a few four-point sparkles.
    let stars = "";
    for (let i = 0; i < 110; i++) stars += `<circle cx="${f(rnd() * W)}" cy="${f(rnd() * H)}" r="${f(0.25 + rnd() * 0.9)}" opacity="${f(0.25 + rnd() * 0.7)}"/>`;
    for (let i = 0; i < 9; i++) { const x = 20 + rnd() * 260, y = 20 + rnd() * 380; stars += `<polygon points="${star(4, 4 + rnd() * 3, 0.8, -Math.PI / 2, x, y)}" opacity=".85"/>`; }
    s += `<g fill="#ffffff">${stars}</g>`;
  }
  if (cls === "ethereal") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/>`;
    // Mother-of-pearl growth lines.
    let nacre = "";
    for (let i = 0; i < 44; i++) {
      const y0 = -20 + i * 10.5, ph = i * 0.45, amp = 6 + (i % 5) * 2;
      let d = "";
      for (let x = -10; x <= 310; x += 10) d += `${x === -10 ? "M" : "L"}${x},${f(y0 + amp * Math.sin(x / 36 + ph) + 4 * Math.sin(x / 13 + ph * 2))} `;
      nacre += `<path d="${d}" stroke-opacity="${f(0.26 + (i % 3) * 0.12)}"/>`;
    }
    s += `<g fill="none" stroke="url(#${p}-nacre)" stroke-width=".85">${nacre}</g><rect width="${W}" height="${H}" fill="url(#${p}-veil)"/>`;
    // Translucent glass panes suspended in the material.
    for (const [x, y, w, h, r] of [[18, 54, 84, 120, -8], [196, 30, 92, 104, 6], [10, 226, 110, 96, 4], [184, 214, 104, 130, -5], [96, 300, 120, 90, 2]] as const)
      s += `<g transform="rotate(${r} ${x + w / 2} ${y + h / 2})"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#ffffff" fill-opacity=".045" stroke="#ffffff" stroke-opacity=".22" stroke-width=".7"/><path d="M${x + 10},${y + 1} H${x + w - 10}" stroke="#ffffff" stroke-opacity=".55" stroke-width=".8"/></g>`;
  }
  if (cls === "divine") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/>`;
    let rays = "";
    for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2; rays += `<path d="M${polar(30, a)} L${polar(i % 2 ? 230 : 330, a)}" stroke-opacity="${i % 4 ? 0.07 : 0.16}"/>`; }
    s += `<g stroke="#f2e8c9" stroke-width=".5">${rays}</g>`;
    s += guilloche(24, 26, 8.5, 12, 4.5, "#e9d9a6", 0.2);
    s += guilloche(10, 210, 9, 18, 3, "#e8edf5", 0.12, 0.4);
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-glory)"/>`;
  }
  if (cls === "transcendent") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-base)"/>`;
    // Prismatic glass tessellation with smoothly shifting hue.
    const side = 26, hgt = side * Math.sqrt(3) / 2;
    let tri = "";
    for (let row = -1; row * hgt < H + hgt; row++)
      for (let col = -1; col * side / 2 < W + side; col++) {
        const x = col * side / 2, y = row * hgt, up = (col + row) % 2 === 0;
        const pts = up ? [[x, y + hgt], [x + side / 2, y], [x + side, y + hgt]] : [[x, y], [x + side, y], [x + side / 2, y + hgt]];
        const h = 190 + (x * 0.55 + y * 0.35) % 170 + rnd() * 18;
        tri += `<polygon points="${pts.map((q) => q.map(f).join(",")).join(" ")}" fill="hsl(${f(h)} 70% ${f(9 + rnd() * 14)}%)"/>`;
      }
    s += `<g stroke="#bfe9ff" stroke-opacity=".12" stroke-width=".5">${tri}</g>`;
    // Second, larger hexagonal plane for depth.
    let hex = "";
    const R = 34, w = R * Math.sqrt(3);
    for (let y = 0, row = 0; y < H + R; y += R * 1.5, row++)
      for (let x = (row % 2) * w / 2; x < W + w; x += w) hex += `<polygon points="${ring(6, R, Math.PI / 6).replace(/[\d.]+,[\d.]+/g, (m) => { const [a, b] = m.split(",").map(Number); return `${f(a - CX + x)},${f(b - CY + y)}`; })}"/>`;
    s += `<g fill="none" stroke="url(#${p}-prism)" stroke-opacity=".28" stroke-width=".7">${hex}</g><rect width="${W}" height="${H}" fill="url(#${p}-core2)"/>`;
  }
  if (cls === "apex") {
    s += `<rect width="${W}" height="${H}" fill="url(#${p}-cf)"/>`;
    let rays = "";
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; rays += `<path d="M${polar(20, a - 0.008)} L${polar(330, a - 0.012)} L${polar(330, a + 0.012)} L${polar(20, a + 0.008)} Z" fill="url(#${p}-${i % 3 ? "plat" : "gold"})" opacity="${i % 3 ? 0.07 : 0.16}"/>`; }
    s += `<g>${rays}</g>`;
    s += guilloche(16, 92, 9, 14, 3.5, "#d9b25a", 0.18);
    // Prismatic facet field surrounding the emblem.
    let fac = "";
    for (let i = 0; i < 36; i++) {
      const a1 = (i / 36) * Math.PI * 2, a2 = ((i + 1) / 36) * Math.PI * 2, r1 = 74 + (i % 3) * 4, r2 = 104 + (i % 2) * 10;
      fac += `<polygon points="${polar(r1, a1)} ${polar(r1, a2)} ${polar(r2, (a1 + a2) / 2)}" fill="hsl(${f((i * 37) % 360)} 70% 70%)" fill-opacity=".07" stroke="url(#${p}-prism)" stroke-opacity=".3" stroke-width=".5"/>`;
    }
    s += `<g>${fac}</g><rect width="${W}" height="${H}" fill="url(#${p}-crown)"/>`;
  }
  const brush = { diamond: 0.25, celestial: 0.15, ethereal: 0.1, transcendent: 0.2 } as Partial<Record<CardClass, number>>;
  s += `<rect width="${W}" height="${H}" fill="#fff" filter="url(#${p}-brush)" opacity="${brush[cls] ?? 0.55}"/>`;
  return s;
}

function emblem(p: string, cls: CardClass) {
  const cx = CX, cy = CY;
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
    return `<circle cx="${cx}" cy="${cy}" r="70" fill="none" stroke="url(#${p}-metal)" stroke-width="1.2" opacity=".7"/><circle cx="${cx}" cy="${cy}" r="66" fill="#11151b" stroke="url(#${p}-metal)" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="60" fill="none" stroke="#fff" stroke-opacity=".25"/>${petals}${ticks}<circle cx="${cx}" cy="${cy}" r="14" fill="url(#${p}-metal)" stroke="#2a2e34"/><circle cx="${cx}" cy="${cy}" r="4" fill="#2a2e34"/>`;
  }
  if (cls === "gold") {
    const dia = (r: number) => `${cx},${cy - r} ${f(cx + r * 0.78)},${cy} ${cx},${cy + r} ${f(cx - r * 0.78)},${cy}`;
    let rays = "";
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rays += `<line x1="${f(cx + 22 * Math.cos(a))}" y1="${f(cy + 22 * Math.sin(a))}" x2="${f(cx + 40 * Math.cos(a))}" y2="${f(cy + 40 * Math.sin(a))}" stroke="#f2c75c" stroke-width=".8" opacity=".7"/>`; }
    return `${[70, 56, 42, 28].map((r, i) => `<polygon points="${dia(r)}" fill="${i === 0 ? "#0b0b0b" : "none"}" stroke="url(#${p}-metal)" stroke-width="${i === 0 ? 4 : 2.2}"/>`).join("")}<polygon points="${dia(64)}" fill="none" stroke="#fff3c4" stroke-opacity=".35" stroke-width=".6" stroke-dasharray="1 2"/><polygon points="${dia(18)}" fill="url(#${p}-metal)" stroke="#3b2705"/><polygon points="${cx},${cy - 18} ${cx + 14},${cy} ${cx},${cy}" fill="#fff8d8" opacity=".55"/>${rays}`;
  }
  if (cls === "diamond") {
    const T = [cx, cy - 66], B = [cx, cy + 66], L = [cx - 48, cy], R = [cx + 48, cy], F = [cx - 10, cy + 12], K = [cx + 14, cy - 10];
    const face = (q: number[][], fill: string, op: number) => `<polygon points="${q.map((x) => x.join(",")).join(" ")}" fill="${fill}" fill-opacity="${op}" stroke="#e9fbff" stroke-opacity=".7" stroke-width=".8"/>`;
    return `<circle cx="${cx}" cy="${cy}" r="70" fill="#9be8ff" opacity=".08"/><polygon points="${ring(8, 74, Math.PI / 8)}" fill="none" stroke="#bfe9ff" stroke-opacity=".3" stroke-width=".7"/>${face([T, L, K], "#6c5cff", 0.55)}${face([T, K, R], "#9be8ff", 0.45)}${face([T, L, F], "#c9f3ff", 0.7)}${face([T, F, R], "#5ab8ff", 0.6)}${face([B, L, F], "#3b6dff", 0.7)}${face([B, F, R], "#7ad2ff", 0.55)}${face([B, L, K], "#2b2380", 0.35)}${face([B, K, R], "#4b8bff", 0.35)}<polygon points="${T.join(",")} ${T[0] - 12},${T[1] + 34} ${T[0] + 6},${T[1] + 30}" fill="#fff" opacity=".7"/>`;
  }
  if (cls === "mythic") {
    return `<g class="hsc-pulse"><circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="url(#${p}-holo)" stroke-width="1.2" opacity=".7"/></g>
    <g class="hsc-orbit"><ellipse cx="${cx}" cy="${cy}" rx="70" ry="22" fill="none" stroke="#f4f5ff" stroke-opacity=".55" stroke-width="1"/><circle cx="${cx + 70}" cy="${cy}" r="2.6" fill="#fff"/></g>
    <g class="hsc-orbit hsc-rev"><ellipse cx="${cx}" cy="${cy}" rx="22" ry="70" fill="none" stroke="#ffd36e" stroke-opacity=".45" stroke-width="1"/><circle cx="${cx}" cy="${cy - 70}" r="2.2" fill="#ffd36e"/></g>
    <circle cx="${cx}" cy="${cy}" r="40" fill="url(#${p}-holo)" opacity=".85"/><circle cx="${cx}" cy="${cy}" r="33" fill="#05040a"/><circle cx="${cx}" cy="${cy}" r="33" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="24" fill="none" stroke="url(#${p}-holo)" stroke-opacity=".5" stroke-width="5"/>`;
  }
  if (cls === "obsidian") {
    // Faceted volcanic-glass blade star around a crimson core with machined inner layers.
    let blades = "";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2, R = i % 2 ? 50 : 68, w = Math.PI / 8;
      const T = polar(R, a), L = polar(16, a - w), Rr = polar(16, a + w), C = `${cx},${cy}`;
      blades += `<polygon points="${C} ${L} ${T}" fill="#3a3d46" stroke="#ff3b4f" stroke-opacity=".45" stroke-width=".6"/><polygon points="${C} ${T} ${Rr}" fill="#0d0d11" stroke="#ff3b4f" stroke-opacity=".45" stroke-width=".6"/><path d="M${C} L${T}" stroke="#e3e6ee" stroke-opacity=".6" stroke-width=".6"/>`;
    }
    let inner = "";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2 + Math.PI / 8, T = polar(36, a), L = polar(12, a - Math.PI / 8), Rr = polar(12, a + Math.PI / 8);
      inner += `<polygon points="${cx},${cy} ${L} ${T}" fill="#8a0618"/><polygon points="${cx},${cy} ${T} ${Rr}" fill="#e01e37" opacity=".85"/>`;
    }
    return `<polygon points="${ring(8, 74, Math.PI / 8)}" fill="#050507" stroke="url(#${p}-metal)" stroke-width="3"/><polygon points="${ring(8, 69, Math.PI / 8)}" fill="none" stroke="#e01e37" stroke-opacity=".55" stroke-width=".8"/>
      <polygon points="${ring(8, 58, 0)}" fill="none" stroke="url(#${p}-metal)" stroke-width=".8" opacity=".6"/>
      ${blades}${inner}
      <rect x="${cx - 21}" y="${cy - 21}" width="42" height="42" transform="rotate(45 ${cx} ${cy})" fill="none" stroke="url(#${p}-metal)" stroke-width="1.6"/>
      <circle cx="${cx}" cy="${cy}" r="20" fill="#08080b" stroke="url(#${p}-metal)" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="16.5" fill="none" stroke="#e01e37" stroke-opacity=".7" stroke-width=".6"/>
      <polygon points="${ring(6, 13, Math.PI / 6)}" fill="url(#${p}-gem)" stroke="#ffd0d5" stroke-opacity=".5" stroke-width=".5"/><polygon points="${cx},${cy - 13} ${f(cx + 11.3)},${cy - 6.5} ${cx},${cy}" fill="#fff" opacity=".35"/>`;
  }
  if (cls === "celestial") {
    let ticks = "";
    for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, l = i % 6 ? 2.5 : 6; ticks += `<path d="M${polar(66, a)} L${polar(66 - l, a)}"/>`; }
    const cons: [number, number][] = [[-30, -24], [-12, -36], [8, -28], [26, -38], [36, -12], [20, 14], [-4, 30], [-26, 18]];
    return `<circle cx="${cx}" cy="${cy}" r="72" fill="#040a1e" stroke="url(#${p}-metal)" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="68" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width=".6"/>
      <g stroke="#cfe6ff" stroke-width=".7" stroke-opacity=".8">${ticks}</g>
      <path d="M${cons.map(([x, y]) => `${cx + x},${cy + y}`).join(" L")}" fill="none" stroke="#9cc8ff" stroke-opacity=".45" stroke-width=".6"/>
      ${cons.map(([x, y], i) => `<circle cx="${cx + x}" cy="${cy + y}" r="${i % 3 ? 1 : 1.6}" fill="#ffffff"/>`).join("")}
      <g class="hsc-orbit"><ellipse cx="${cx}" cy="${cy}" rx="58" ry="17" fill="none" stroke="url(#${p}-metal)" stroke-width="1.8"/><circle cx="${cx + 58}" cy="${cy}" r="2.4" fill="#ffffff"/></g>
      <g class="hsc-orbit hsc-rev"><ellipse cx="${cx}" cy="${cy}" rx="58" ry="17" transform="rotate(60 ${cx} ${cy})" fill="none" stroke="url(#${p}-metal)" stroke-width="1.4"/></g>
      <g class="hsc-orbit hsc-slow"><ellipse cx="${cx}" cy="${cy}" rx="58" ry="17" transform="rotate(-60 ${cx} ${cy})" fill="none" stroke="#7fd4ff" stroke-opacity=".7" stroke-width="1.2"/><circle cx="${cx - 29}" cy="${f(cy + 50.2)}" r="2" fill="#7fd4ff"/></g>
      <ellipse cx="${cx}" cy="${cy}" rx="17" ry="58" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width=".8"/>
      <circle cx="${cx}" cy="${cy}" r="26" fill="url(#${p}-star)" opacity=".75"/><polygon points="${star(4, 24, 4.5)}" fill="#ffffff"/><polygon points="${star(4, 12, 3, -Math.PI / 4)}" fill="#ffffff" opacity=".75"/>`;
  }
  if (cls === "ethereal") {
    // Flower-of-life lenses in translucent opal around a single pearl.
    const hues = ["#ffc8e8", "#c8fff0", "#d9ccff", "#ffe2c4", "#c8e4ff", "#f0c8ff"];
    let lenses = "";
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; lenses += `<circle cx="${f(cx + 28 * Math.cos(a))}" cy="${f(cy + 28 * Math.sin(a))}" r="28" fill="${hues[i]}" fill-opacity=".2" stroke="#ffffff" stroke-opacity=".55" stroke-width=".8"/>`; }
    let pearls = "";
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; pearls += `<circle cx="${f(cx + 70 * Math.cos(a))}" cy="${f(cy + 70 * Math.sin(a))}" r="${i % 3 ? 1.8 : 2.8}" fill="url(#${p}-pearl)"/>`; }
    return `<circle cx="${cx}" cy="${cy}" r="64" fill="#ffffff" fill-opacity=".04" stroke="url(#${p}-metal)" stroke-width="2.4"/><circle cx="${cx}" cy="${cy}" r="60" fill="none" stroke="url(#${p}-nacre)" stroke-width="1.2" opacity=".8"/>
      ${pearls}<g class="hsc-drift">${lenses}<circle cx="${cx}" cy="${cy}" r="28" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width=".9"/></g>
      <circle cx="${cx}" cy="${cy}" r="56" fill="none" stroke="#ffffff" stroke-opacity=".2" stroke-width=".5" stroke-dasharray="2 3"/>
      <circle cx="${cx}" cy="${cy}" r="15" fill="url(#${p}-pearl)" stroke="#ffffff" stroke-opacity=".7" stroke-width=".6"/><ellipse cx="${cx - 5}" cy="${cy - 6}" rx="5" ry="3" fill="#ffffff" opacity=".85"/><circle cx="${cx}" cy="${cy}" r="15" fill="url(#${p}-nacre)" opacity=".18"/>`;
  }
  if (cls === "divine") {
    // Precision-machined white-gold sun medallion.
    let teeth = "";
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, w = Math.PI / 96; teeth += `${polar(66, a - w * 1.4)} ${polar(71, a - w)} ${polar(71, a + w)} ${polar(66, a + w * 1.4)} `; }
    let ticks = "";
    for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2; ticks += `<path d="M${polar(58, a)} L${polar(i % 5 ? 54 : 51, a)}"/>`; }
    let rays = "";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2, R = i % 2 ? 40 : 48, w = i % 2 ? 0.07 : 0.1;
      rays += `<polygon points="${polar(22, a - w)} ${polar(R, a)} ${polar(22, a)}" fill="#fffdf3"/><polygon points="${polar(22, a)} ${polar(R, a)} ${polar(22, a + w)}" fill="#a38f58"/>`;
    }
    let brilliant = "";
    for (let i = 0; i < 8; i++) { const a1 = (i / 8) * Math.PI * 2, a2 = ((i + 1) / 8) * Math.PI * 2; brilliant += `<polygon points="${cx},${cy} ${polar(13, a1)} ${polar(13, a2)}" fill="${i % 2 ? "#fff8e2" : "#d6c394"}"/>`; }
    return `<polygon points="${teeth}" fill="url(#${p}-metal)" stroke="#2c2412" stroke-width=".6"/><circle cx="${cx}" cy="${cy}" r="66" fill="#0d0b07"/>
      <circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="url(#${p}-plat)" stroke-width="2.2"/><g stroke="#f2e8c9" stroke-width=".6">${ticks}</g><circle cx="${cx}" cy="${cy}" r="50" fill="none" stroke="url(#${p}-metal)" stroke-width="1"/>
      <g class="hsc-orbit hsc-slow"><circle cx="${cx}" cy="${cy}" r="45" fill="none" stroke="#fff4d2" stroke-opacity=".4" stroke-width=".6" stroke-dasharray=".8 2.4"/></g>
      ${rays}<circle cx="${cx}" cy="${cy}" r="21" fill="url(#${p}-metal)" stroke="#2c2412" stroke-width=".8"/><circle cx="${cx}" cy="${cy}" r="17" fill="none" stroke="url(#${p}-plat)" stroke-width="1.4"/>
      ${brilliant}<polygon points="${ring(8, 13)}" fill="none" stroke="#fffdf3" stroke-width=".5"/>`;
  }
  if (cls === "transcendent") {
    // A prismatic tesseract inside counter-rotating rings.
    const hexPts = (r: number) => Array.from({ length: 6 }, (_, i) => [cx + r * Math.cos((i / 6) * Math.PI * 2 - Math.PI / 2), cy + r * Math.sin((i / 6) * Math.PI * 2 - Math.PI / 2)]);
    const o = hexPts(58), n = hexPts(28);
    const P = (q: number[]) => q.map(f).join(",");
    const cube = (v: number[][], ops: number[]) =>
      `<polygon points="${P([cx, cy])} ${P(v[5])} ${P(v[0])} ${P(v[1])}" fill="#8f9bff" fill-opacity="${ops[0]}"/><polygon points="${P([cx, cy])} ${P(v[1])} ${P(v[2])} ${P(v[3])}" fill="#7fe3d0" fill-opacity="${ops[1]}"/><polygon points="${P([cx, cy])} ${P(v[3])} ${P(v[4])} ${P(v[5])}" fill="#ff9be4" fill-opacity="${ops[2]}"/>`;
    return `<g class="hsc-orbit"><circle cx="${cx}" cy="${cy}" r="72" fill="none" stroke="url(#${p}-prism)" stroke-width="1.4" stroke-dasharray="18 6 2 6"/></g>
      <g class="hsc-orbit hsc-rev"><circle cx="${cx}" cy="${cy}" r="66" fill="none" stroke="url(#${p}-metal)" stroke-width="2"/><circle cx="${cx}" cy="${cy - 66}" r="2.6" fill="#f6dcff"/><circle cx="${cx}" cy="${cy + 66}" r="2.6" fill="#7fe3d0"/></g>
      ${cube(o, [0.3, 0.22, 0.26])}<polygon points="${o.map(P).join(" ")}" fill="none" stroke="url(#${p}-metal)" stroke-width="1.8"/>
      ${o.map((v, i) => `<path d="M${P(v)} L${P(n[i])}" stroke="#f6dcff" stroke-opacity=".6" stroke-width=".8"/>`).join("")}
      ${cube(n, [0.55, 0.45, 0.5])}<polygon points="${n.map(P).join(" ")}" fill="none" stroke="#ffffff" stroke-opacity=".85" stroke-width="1.1"/>
      <path d="M${cx},${cy} L${P(n[1])} M${cx},${cy} L${P(n[3])} M${cx},${cy} L${P(n[5])}" stroke="#ffffff" stroke-opacity=".7" stroke-width=".7"/>
      <polygon points="${cx},${cy - 9} ${cx + 6},${cy} ${cx},${cy + 9} ${cx - 6},${cy}" fill="#ffffff"/>`;
  }
  // apex — the zenith crest: stacked chevrons of platinum and gold under a prismatic diamond.
  let laurel = "";
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const a = Math.PI / 2 + side * (0.5 + i * 0.27), x = cx + 60 * Math.cos(a), y = cy + 8 + 52 * Math.sin(a);
      laurel += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="7" ry="2.6" transform="rotate(${f((a * 180) / Math.PI + side * 70)} ${f(x)} ${f(y)})" fill="url(#${p}-gold)"/>`;
    }
  const chev = (w: number, y: number, fill: string) => `<polygon points="${cx - w},${y + w * 0.62} ${cx},${y} ${cx + w},${y + w * 0.62} ${cx + w - 9},${y + w * 0.62 + 4} ${cx},${y + 9} ${cx - w + 9},${y + w * 0.62 + 4}" fill="${fill}" stroke="#000" stroke-opacity=".6" stroke-width=".6"/>`;
  const gem = (gx: number, gy: number, s: number) => {
    const T = [gx, gy - s], R = [gx + s * 0.8, gy], B = [gx, gy + s * 1.1], L = [gx - s * 0.8, gy], M = [gx, gy];
    const q = (a: number[], b: number[], c: string, op: number) => `<polygon points="${a.join(",")} ${b.join(",")} ${M.join(",")}" fill="${c}" fill-opacity="${op}" stroke="#fff" stroke-opacity=".7" stroke-width=".5"/>`;
    return q(T, R, "#9be8ff", 0.85) + q(R, B, "#c7a8ff", 0.8) + q(B, L, "#ff9be4", 0.7) + q(L, T, "#fff", 0.9);
  };
  return `<polygon points="${star(16, 74, 69)}" fill="#050506" stroke="url(#${p}-gold)" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="66" fill="none" stroke="url(#${p}-plat)" stroke-width="2.4"/><circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="#d9b25a" stroke-opacity=".5" stroke-width=".6"/>
    <g class="hsc-orbit"><ellipse cx="${cx}" cy="${cy}" rx="64" ry="20" fill="none" stroke="url(#${p}-prism)" stroke-width="1.1" opacity=".9"/><circle cx="${cx + 64}" cy="${cy}" r="2.2" fill="#ffffff"/></g>
    ${laurel}
    ${chev(46, cy - 6, `url(#${p}-plat)`)}${chev(36, cy + 6, `url(#${p}-gold)`)}${chev(26, cy + 18, `url(#${p}-plat)`)}${chev(16, cy + 30, `url(#${p}-gold)`)}
    <rect x="${cx - 30}" y="${cy + 46}" width="60" height="3" fill="url(#${p}-plat)"/><rect x="${cx - 20}" y="${cy + 51}" width="40" height="2" fill="url(#${p}-gold)"/>
    <circle cx="${cx}" cy="${cy - 26}" r="16" fill="#ffffff" opacity=".08"/>${gem(cx, cy - 28, 13)}`;
}

/** Class-specific frame ornament. */
function ornament(p: string, cls: CardClass) {
  let s = "";
  if (cls === "bronze") {
    for (const [x, y] of [[26, 30], [274, 30], [26, 440], [274, 440], [26, 210], [274, 210]]) s += `<circle cx="${x}" cy="${y}" r="5" fill="url(#${p}-metal)" stroke="#1c120a" stroke-width="1"/><path d="M${x - 3},${y} H${x + 3} M${x},${y - 3} V${y + 3}" stroke="#1c120a" stroke-width="1.2"/>`;
    let hz = "";
    for (let i = 0; i < 18; i++) hz += `<path d="M${70 + i * 9},407 l6,0 l-6,8 l-6,0 Z" fill="${i % 2 ? "#e8a25c" : "#1a1410"}" opacity=".8"/>`;
    s += `<g>${hz}</g>`;
  }
  if (cls === "silver") {
    s += `<path d="${shell(19, 12)}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width=".5"/>`;
    for (const [x, y, r] of [[22, 22, 0], [278, 22, 90], [278, 448, 180], [22, 448, 270]]) s += `<path d="M0,0 h22 M0,0 v22 M4,4 h12 M4,4 v12" transform="translate(${x},${y}) rotate(${r})" stroke="#fff" stroke-width="1" fill="none"/>`;
  }
  if (cls === "gold") {
    for (const [x, y, r] of [[16, 16, 0], [284, 16, 90], [284, 454, 180], [16, 454, 270]]) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M0,0 h34 v4 h-30 v30 h-4 Z" fill="url(#${p}-metal)"/><path d="M8,8 h20 v3 h-17 v17 h-3 Z" fill="url(#${p}-metal)" opacity=".85"/><circle cx="16" cy="16" r="2.6" fill="#fff3c4"/></g>`;
    s += `<path d="M150,236 l10,10 -10,10 -10,-10 Z" fill="url(#${p}-metal)" stroke="#3b2705"/>`;
  }
  if (cls === "diamond") {
    for (let i = 0; i < 14; i++) { const y = 30 + i * 26; s += `<path d="M2,${y} L14,${y + 8} L14,${y + 20} L2,${y + 26} Z" fill="#e9fbff" fill-opacity="${f(0.08 + (i % 3) * 0.07)}"/><path d="M298,${y} L286,${y + 8} L286,${y + 20} L298,${y + 26} Z" fill="#9be8ff" fill-opacity="${f(0.08 + ((i + 1) % 3) * 0.07)}"/>`; }
    s += `<path d="${shell(1.5)}" fill="none" stroke="#ff7ad9" stroke-opacity=".35" stroke-width="1" transform="translate(-.8,0)"/><path d="${shell(1.5)}" fill="none" stroke="#8affd1" stroke-opacity=".35" stroke-width="1" transform="translate(.8,0)"/>`;
  }
  if (cls === "mythic") {
    for (const [x, y, r] of [[18, 18, 0], [282, 18, 90], [282, 452, 180], [18, 452, 270]]) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M0,0 C18,0 26,6 30,18 M0,0 C0,18 6,26 18,30" stroke="#f7d77a" stroke-width="1.6" fill="none"/><path d="M6,6 C16,6 20,10 22,18 M6,6 C6,16 10,20 18,22" stroke="#f7d77a" stroke-width=".8" fill="none" opacity=".8"/><circle cx="6" cy="6" r="2.4" fill="#fff3c4"/></g>`;
    s += `<path d="${shell(1.5)} ${shell(14, 14)}" fill="url(#${p}-holo)" fill-rule="evenodd" opacity=".28"/>`;
  }
  if (cls === "obsidian") {
    // Blade-cut corners, crimson inlay and side notches.
    for (const [x, y, r] of CORNERS) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M14,14 L58,14 L48,22 L22,22 L22,48 L14,58 Z" fill="url(#${p}-metal)" stroke="#000" stroke-width=".6"/><path d="M24,24 L42,24 L24,42 Z" fill="#e01e37" opacity=".85"/><path d="M14,14 L30,30" stroke="#ff8a95" stroke-width=".8"/></g>`;
    for (const [x, d] of [[14, 1], [286, -1]] as const) s += `<path d="M${x},128 L${x + d * 14},152 L${x},176 Z" fill="#050507" stroke="url(#${p}-metal)" stroke-width="1"/><path d="M${x},140 L${x + d * 7},152 L${x},164" fill="none" stroke="#e01e37" stroke-width="1"/>`;
    s += `<path d="${shell(12.4, 14)}" fill="none" stroke="#e01e37" stroke-opacity=".75" stroke-width=".8"/>`;
  }
  if (cls === "celestial") {
    // Star crests at the corners and a column of lunar phases either side of the emblem.
    for (const [x, y, r] of CORNERS) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M14,40 A26,26 0 0 1 40,14" fill="none" stroke="url(#${p}-metal)" stroke-width="1.6"/><path d="M14,52 A38,38 0 0 1 52,14" fill="none" stroke="#cfe6ff" stroke-opacity=".4" stroke-width=".6"/><polygon points="${star(4, 7, 1.6, -Math.PI / 2, 27, 27)}" fill="#ffffff"/></g>`;
    for (let i = 0; i < 7; i++) {
      const y = 82 + i * 22, k = (i - 3) / 3;
      for (const x of [34, 266]) s += `<circle cx="${x}" cy="${y}" r="4.2" fill="#0a1430" stroke="url(#${p}-metal)" stroke-width=".7"/><ellipse cx="${x}" cy="${y}" rx="${f(Math.abs(k) * 4.2)}" ry="4.2" fill="${i < 3 ? "#0a1430" : "#dfeaff"}"/><path d="M${x},${f(y - 4.2)} A4.2,4.2 0 0 ${i < 3 ? 0 : 1} ${x},${f(y + 4.2)}" fill="#dfeaff" opacity="${i === 3 ? 1 : 0.95}"/>`;
    }
    s += `<path d="${shell(12.4, 14)}" fill="none" stroke="url(#${p}-aur)" stroke-width=".9"/>`;
  }
  if (cls === "ethereal") {
    // A floating inner frame of opal glass and pearl beads.
    s += `<path d="${shell(19, 12)}" fill="none" stroke="url(#${p}-nacre)" stroke-opacity=".8" stroke-width="1.2"/><path d="${shell(22, 11)}" fill="none" stroke="#ffffff" stroke-opacity=".25" stroke-width=".5"/>`;
    for (const [x, y, r] of CORNERS) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M18,46 C18,28 28,18 46,18" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width="1"/><path d="M24,40 C24,31 31,24 40,24" fill="none" stroke="url(#${p}-nacre)" stroke-width="1.4"/><circle cx="25" cy="25" r="3.4" fill="url(#${p}-pearl)"/></g>`;
    for (let i = 0; i < 9; i++) s += `<circle cx="${102 + i * 12}" cy="58" r="1.8" fill="url(#${p}-pearl)"/><circle cx="${102 + i * 12}" cy="242" r="1.8" fill="url(#${p}-pearl)"/>`;
  }
  if (cls === "divine") {
    // Layered white-gold corner architecture and a radiant crest.
    for (const [x, y, r] of CORNERS) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M14,14 h44 v4 h-40 v40 h-4 Z" fill="url(#${p}-metal)"/><path d="M22,22 h28 v3 h-25 v25 h-3 Z" fill="url(#${p}-plat)"/><path d="M30,30 h14 v2 h-12 v12 h-2 Z" fill="url(#${p}-metal)"/>${[0, 1, 2, 3].map((i) => `<circle cx="${62 + i * 6}" cy="16" r=".9" fill="#fff4d2"/><circle cx="16" cy="${62 + i * 6}" r=".9" fill="#fff4d2"/>`).join("")}<circle cx="26" cy="26" r="2.2" fill="#fffdf3"/></g>`;
    let fan = "";
    for (let i = 0; i < 11; i++) { const a = Math.PI + (i / 10) * Math.PI; fan += `<path d="M${polar(4, a, 150, 26)} L${polar(i % 2 ? 11 : 15, a, 150, 26)}"/>`; }
    s += `<g stroke="url(#${p}-metal)" stroke-width="1.2">${fan}</g><circle cx="150" cy="26" r="3" fill="url(#${p}-plat)"/>`;
    s += `<path d="${shell(12.4, 14)}" fill="none" stroke="url(#${p}-plat)" stroke-width=".9"/><path d="${shell(19, 12)}" fill="none" stroke="url(#${p}-metal)" stroke-opacity=".7" stroke-width=".6"/>`;
  }
  if (cls === "transcendent") {
    // Stepped iridescent corners, prism slits and a doubled prismatic inlay.
    for (const [x, y, r] of CORNERS) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M14,14 H60 V19 H40 V24 H28 V40 H24 V60 H19 V14 Z" fill="url(#${p}-metal)" stroke="#000" stroke-opacity=".5" stroke-width=".5"/><path d="M30,30 H44 L30,44 Z" fill="url(#${p}-prism)" opacity=".85"/></g>`;
    for (let i = 0; i < 6; i++) for (const x of [24, 272]) s += `<rect x="${x}" y="${92 + i * 22}" width="4" height="14" fill="url(#${p}-prism)" opacity="${f(0.35 + (i % 3) * 0.2)}"/>`;
    s += `<path d="${shell(12.4, 14)}" fill="none" stroke="url(#${p}-prism)" stroke-width="1"/><path d="${shell(19, 12)}" fill="none" stroke="url(#${p}-prism)" stroke-opacity=".5" stroke-width=".6"/>`;
  }
  if (cls === "apex") {
    // Triple frame (black chrome, gold inlay, platinum band), crowned corners and crests.
    s += `<path d="${shell(16.5, 13)} ${shell(20, 12)}" fill="url(#${p}-plat)" fill-rule="evenodd"/><path d="${shell(12.4, 14)}" fill="none" stroke="url(#${p}-gold)" stroke-width="1.4"/><path d="${shell(21.5, 11)}" fill="none" stroke="url(#${p}-gold)" stroke-opacity=".6" stroke-width=".5"/>`;
    for (const [x, y, r] of CORNERS) s += `<g transform="translate(${x},${y}) rotate(${r})"><path d="M14,14 h50 l-6,6 h-38 v38 l-6,6 Z" fill="url(#${p}-gold)" stroke="#000" stroke-width=".5"/><path d="M26,40 L26,30 L31,34 L35,26 L39,34 L44,30 L44,40 Z" transform="rotate(-45 35 33) translate(-2,-2)" fill="url(#${p}-plat)" stroke="#000" stroke-width=".4"/></g>`;
    for (const [y, d] of [[22, 1], [448, -1]] as const) s += `<path d="M132,${y} L150,${y - d * 10} L168,${y} L150,${y + d * 6} Z" fill="url(#${p}-gold)" stroke="#000" stroke-width=".5"/><path d="M142,${y} L150,${y - d * 5} L158,${y} L150,${y + d * 3} Z" fill="url(#${p}-prism)"/>`;
    for (let i = 0; i < 9; i++) for (const x of [25, 275]) s += `<path d="M${x - 3},${84 + i * 18} H${x + 3}" stroke="url(#${p}-gold)" stroke-width="${i % 4 ? 1 : 2}"/>`;
    // Gold studs set into the platinum band.
    for (let y = 48; y <= 422; y += 18) for (const x of [18.2, 281.8]) s += `<circle cx="${x}" cy="${y}" r=".9" fill="#fff1c2"/>`;
    for (let x = 44; x <= 256; x += 18) if (x < 124 || x > 176) for (const y of [18.2, 451.8]) s += `<circle cx="${x}" cy="${y}" r=".9" fill="#fff1c2"/>`;
  }
  return s;
}

/**
 * Architecture that accumulates with the class: every class keeps everything below it
 * and adds more structure (bevels, machined scales, sub-frames, gauges, screws, crests).
 */
function architecture(p: string, cls: CardClass) {
  const t = tierOf(cls), c = CLASS_STYLE[cls];
  let s = "";
  if (t >= 2) s += `<path d="${shell(4.5, 17)}" fill="none" stroke="${c.metal[2]}" stroke-opacity=".35" stroke-width=".5"/>`;
  if (t >= 3) {
    // Machined scale along the stats deck.
    const n = 8 + t * 2;
    let ticks = "";
    for (let i = 0; i <= n; i++) { const x = 36 + (i * 228) / n; ticks += `<path d="M${f(x)},251 V${i % 4 ? 254 : 256} M${f(x)},401 V${i % 4 ? 398 : 396}"/>`; }
    s += `<g stroke="${c.metal[2]}" stroke-opacity=".45" stroke-width=".5">${ticks}</g>`;
  }
  if (t >= 4) for (const [x, y, r] of CORNERS) s += `<path d="M1.5,19.5 L19.5,1.5 L23,5 L5,23 Z" transform="translate(${x},${y}) rotate(${r})" fill="#ffffff" opacity=".12"/>`;
  if (t >= 5) s += `<path d="${core()}" fill="none" stroke="${c.metal[2]}" stroke-opacity=".3" stroke-width=".5" transform="translate(150 150) scale(1.035) translate(-150 -150)"/>`;
  if (t >= 6) {
    s += `<path d="M30,248 L20,258 M270,248 L280,258 M30,404 L20,394 M270,404 L280,394" stroke="${c.accent}" stroke-width="1.2"/>`;
    for (const [x, y] of [[54, 86], [246, 86], [54, 214], [246, 214], [78, 62], [222, 62], [78, 238], [222, 238]]) s += `<circle cx="${x}" cy="${y}" r="1.7" fill="${c.accent}"/>`;
  }
  if (t >= 7) {
    // Side gauges: one lit segment per class reached beyond Mythic.
    for (let i = 0; i < 6; i++) for (const x of [44, 252]) s += `<rect x="${x}" y="${116 + i * 12}" width="4" height="8" fill="${i < t - 5 ? c.accent : c.metal[4]}" opacity="${i < t - 5 ? 0.9 : 0.5}"/>`;
  }
  if (t >= 8) s += `<path d="M34,252 H266 L274,260 V392 L266,400 H34 L26,392 V260 Z" fill="none" stroke="${c.metal[2]}" stroke-opacity=".35" stroke-width=".5"/>`;
  if (t >= 9) for (const [x, y] of [[30, 256], [270, 256], [30, 396], [270, 396]]) s += `<circle cx="${x}" cy="${y}" r="2.6" fill="url(#${p}-metal)" stroke="#000" stroke-width=".4"/><path d="M${x - 1.6},${y - 1.6} L${x + 1.6},${y + 1.6}" stroke="#000" stroke-width=".6"/>`;
  if (t >= 10) s += `<path d="${shell(6.2, 16.5)}" fill="none" stroke="${c.accent}" stroke-opacity=".45" stroke-width=".4"/>`;
  return s;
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
    <path d="M44,299 H256" stroke="${c.metal[2]}" stroke-opacity=".35" stroke-width=".6"/>
    <path d="M120,0 L128,8 H172 L180,0" fill="${c.metal[5]}"/><path d="M120,470 L128,462 H172 L180,470" fill="${c.metal[5]}"/>`;
  const mt = `HITESH · ACADEMIC COLLECTIBLE · SERIES 01 · ${c.name} CLASS · ${c.code} · NO. HS-26-${serial} · `;
  s += `<path id="${p}-mt" d="${shell(8.2, 16)}" fill="none"/><text font-family="var(--font-card-mono), monospace" font-size="4.3" letter-spacing="1.1" fill="${c.metal[5]}" opacity=".85"><textPath href="#${p}-mt">${mt.repeat(4)}</textPath></text>`;
  s += architecture(p, cls) + ornament(p, cls);
  // Accolade ornaments: five subject pips, exceptional seals, streak flame, trailblazer tick.
  s += `<g>${deco.subjectPips.map((lit, i) => `<rect x="${118 + i * 14}" y="456" width="8" height="3" fill="${lit ? c.hi : c.metal[5]}" opacity="${lit ? 1 : 0.6}"/>`).join("")}</g>`;
  const sealAt: [number, number][] = [[68, 453], [86, 453], [232, 453]];
  for (let i = 0; i < Math.min(3, deco.seals); i++) {
    const [x, y] = sealAt[i];
    s += `<circle cx="${x}" cy="${y}" r="5.5" fill="none" stroke="#f7d77a" stroke-width="1"/><path d="M${x},${y - 3.5} l1,2.5 2.7,.2 -2,1.8 .6,2.6 -2.3,-1.4 -2.3,1.4 .6,-2.6 -2,-1.8 2.7,-.2 Z" fill="#f7d77a"/>`;
  }
  if (deco.flame) s += `<path transform="translate(160,120)" d="M36,338 c0,-6 5,-7 4,-12 c4,3 6,7 5,11 c-1,4 -9,5 -9,1 Z" fill="#ff8a3d" opacity=".9"/>`;
  if (deco.trailblazer) s += `<g transform="translate(216,453)"><circle r="5" fill="none" stroke="${c.hi}" stroke-width=".9"/><path d="M0,-4 L1.5,0 L0,4 L-1.5,0 Z" fill="${c.hi}"/></g>`;
  return s;
}

const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" class="hsc-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${body}</svg>`;

/** An SVG as an image address: the browser draws it once and keeps the finished picture. */
export const svgImage = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg.replace(/font-family="var\([^"]*"/g, 'font-family="monospace"'))}`;

/**
 * The card's base: `still` (an image) holds the material and, when nothing in it moves, the
 * emblem too; `moving` (inline SVG, or null) holds only what is animated.
 * `p` must be unique on the page.
 */
export function cardLayers(p: string, cls: CardClass): { still: string; moving: string | null } {
  const c = CLASS_STYLE[cls];
  const animated = (s: string) => /class="hsc-/.test(s);
  const tex = texture(p, cls), emb = emblem(p, cls);
  const head = `<defs>${defs(p, c, cls)}</defs>`;
  const core = (inner: string, back: boolean) => `<g clip-path="url(#${p}-core)">${back ? `<rect width="${W}" height="${H}" fill="rgba(0,0,0,.35)"/>` : ""}${inner}</g>`;
  // Moving strokes inside the material are lifted out of it.
  const lines: string[] = [];
  const stillTex = animated(tex) ? tex.replace(/<path class="hsc-[^>]*\/>/g, (m) => (lines.push(m), "")) : tex;
  const live = (lines.length ? lines.join("") : "") + (animated(emb) ? core(emb, false) : "");
  return {
    still: svgImage(wrap(`${head}<g clip-path="url(#${p}-clip)">${stillTex}${core(animated(emb) ? "" : emb, true)}</g>`)),
    moving: live ? wrap(`${head}<g clip-path="url(#${p}-clip)">${live}</g>`) : null,
  };
}

/** Machined frame with engraved serial and the student's accolade ornaments. */
export function frameSvg(p: string, cls: CardClass, serial: string, deco: Decorations) {
  const c = CLASS_STYLE[cls];
  return wrap(`<defs>${defs(p + "f", c, cls)}</defs>${frame(p + "f", cls, serial, deco)}`);
}

export const FOIL_MASK: Record<Foil, string> = {
  dots: "radial-gradient(circle, #000 1.4px, transparent 1.6px)",
  lines: "repeating-linear-gradient(0deg, #000 0 1px, transparent 1px 3px)",
  rays: "repeating-conic-gradient(from 0deg at 50% 32.3%, #000 0 2.2deg, transparent 2.2deg 7.5deg)",
  facets: "linear-gradient(60deg, #000 25%, transparent 25% 50%, #000 50% 75%, transparent 75%)",
  full: "linear-gradient(#000, #000)",
  shards: "repeating-conic-gradient(from 7deg at 50% 32.3%, #000 0 1.1deg, transparent 1.1deg 9deg, #000 9deg 9.6deg, transparent 9.6deg 17deg)",
  stars: "radial-gradient(circle, #000 .8px, transparent 1.1px)",
  nacre: "repeating-radial-gradient(ellipse 120% 80% at 50% 32.3%, #000 0 1px, transparent 1px 5px)",
  guilloche: "repeating-radial-gradient(circle at 50% 32.3%, #000 0 .7px, transparent .7px 3.2px)",
  prism: "linear-gradient(60deg, #000 25%, transparent 25% 50%, #000 50% 75%, transparent 75%)",
  apex: "repeating-conic-gradient(from 0deg at 50% 32.3%, #000 0 .9deg, transparent .9deg 3.75deg)",
};

export const FRAME_MASK = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 470' preserveAspectRatio='none'><path fill-rule='evenodd' d='${shell(0)} ${shell(14, 14)}'/><path d='${core()}' fill='none' stroke='black' stroke-width='4'/><path d='${DECK}' fill='none' stroke='black' stroke-width='3'/></svg>`,
)}")`;

/** The outer frame band, where the running light travels. */
export const RIM_MASK = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 470' preserveAspectRatio='none'><path fill-rule='evenodd' d='${shell(0.4)} ${shell(14.5, 14)}'/><path d='${core()}' fill='none' stroke='black' stroke-width='2'/></svg>`,
)}")`;

export const formatSerial = (n: number) => String(n).padStart(4, "0");

export function classFor(distinct: number, thresholds: { class: CardClass; min_distinct: number; sort_order: number }[]): CardClass {
  const sorted = [...thresholds].sort((a, b) => b.sort_order - a.sort_order);
  return sorted.find((t) => distinct >= t.min_distinct)?.class ?? "bronze";
}

/** CSS classes for a student's name in the leaderboard, from their authoritative card class. */
export const nameStyleClass = (cls: CardClass) => `hsc-lb-name hsc-lb-${cls}${tierOf(cls) >= 5 ? " hsc-lb-sheen" : ""}`;
