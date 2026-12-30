/**
 * Saree colours: finds them in a photo, names them, and groups them for the shop's colour filter.
 *
 * Every name belongs to a family ("Rani Pink" and "Baby Pink" are both Pink), so the filter stays short
 * however many sarees there are. Used by both the website and the server (server/src/colour-finder.ts).
 */
export type Colour = { name: string; hex: string };

/** The filter's buttons, in the order they appear. */
export const FAMILIES = [
  { name: "Red", hex: "#c4161c" },
  { name: "Maroon", hex: "#6d1427" },
  { name: "Pink", hex: "#d4377f" },
  { name: "Orange", hex: "#e6701e" },
  { name: "Yellow", hex: "#e3b023" },
  { name: "Green", hex: "#2b7a48" },
  { name: "Blue", hex: "#2f7fc0" },
  { name: "Navy", hex: "#1f2a6a" },
  { name: "Purple", hex: "#6b3a92" },
  { name: "Lilac", hex: "#bfa3bd" },
  { name: "Brown", hex: "#6a4128" },
  { name: "Cream", hex: "#eadfc8" },
  { name: "White", hex: "#ffffff" },
  { name: "Grey", hex: "#8c8c8e" },
  { name: "Black", hex: "#17161a" },
  { name: "Gold", hex: "#c9a55a" },
  { name: "Silver", hex: "#c3c5c9" },
] as const;
export type Family = (typeof FAMILIES)[number]["name"];

/** Names used for sarees. Several shades can share one name. Gold and silver are for borders, so a photo never picks them. */
const NAMES: { name: string; family: Family; shades: string[]; borderOnly?: true }[] = [
  { name: "Red", family: "Red", shades: ["#c4161c", "#e0252b", "#a3141b"] },
  { name: "Maroon", family: "Maroon", shades: ["#6d1427", "#551a2a", "#7d1f2b"] },
  { name: "Wine", family: "Maroon", shades: ["#5a1a3c"] },
  { name: "Rani Pink", family: "Pink", shades: ["#c8186b", "#d81e78", "#a80f58"] },
  { name: "Pink", family: "Pink", shades: ["#e8709c"] },
  { name: "Baby Pink", family: "Pink", shades: ["#f0bcc8", "#e8a9b8"] },
  { name: "Onion Pink", family: "Pink", shades: ["#c98488"] },
  { name: "Magenta", family: "Pink", shades: ["#a3147f"] },
  { name: "Peach", family: "Orange", shades: ["#f3b394"] },
  { name: "Orange", family: "Orange", shades: ["#e6701e", "#f08a24", "#d9581a"] },
  { name: "Rust", family: "Orange", shades: ["#a6431f"] },
  { name: "Mustard", family: "Yellow", shades: ["#cf9a1d", "#b98412", "#dba833"] },
  { name: "Yellow", family: "Yellow", shades: ["#f0cb2e", "#f5dc6a"] },
  { name: "Olive", family: "Green", shades: ["#73752f"] },
  { name: "Parrot Green", family: "Green", shades: ["#7db928"] },
  { name: "Green", family: "Green", shades: ["#2f8a45", "#1f7038"] },
  { name: "Bottle Green", family: "Green", shades: ["#14452f", "#0f3a2a", "#1b5238"] },
  { name: "Mint", family: "Green", shades: ["#a9d3bd"] },
  { name: "Teal", family: "Blue", shades: ["#0f6f73", "#15585e"] },
  { name: "Peacock Blue", family: "Blue", shades: ["#1f7fb0", "#0b6fa0", "#1a5f8f"] },
  { name: "Sky Blue", family: "Blue", shades: ["#93c3e3", "#a9cbe0", "#7fb0d6"] },
  { name: "Royal Blue", family: "Blue", shades: ["#2b4fd0"] },
  { name: "Navy", family: "Navy", shades: ["#1b2560", "#1f2a8a", "#170f7e", "#141a3c"] },
  { name: "Purple", family: "Purple", shades: ["#5c2a86", "#43206b", "#7a3fa0"] },
  { name: "Lavender", family: "Lilac", shades: ["#b9a7dd"] },
  { name: "Lilac", family: "Lilac", shades: ["#b99aa6", "#b99ac2", "#9f8090"] },
  { name: "Brown", family: "Brown", shades: ["#6a4128", "#4d3022", "#7d5538"] },
  { name: "Beige", family: "Cream", shades: ["#d6c1a0", "#c8b190"] },
  { name: "Cream", family: "Cream", shades: ["#f0e6d0", "#e6dac2"] },
  { name: "White", family: "White", shades: ["#f8f8f6", "#e9e9ea"] },
  { name: "Grey", family: "Grey", shades: ["#8c8c8e", "#6b6c70", "#a9a9ab"] },
  { name: "Black", family: "Black", shades: ["#17161a", "#26252a"] },
  { name: "Gold", family: "Gold", shades: ["#c9a55a"], borderOnly: true },
  { name: "Silver", family: "Silver", shades: ["#c3c5c9"], borderOnly: true },
];

export const COLOUR_NAMES = NAMES.map((n) => n.name);

type Lab = [number, number, number];

/** OKLab: distances in it match what eyes see far better than distances in RGB. */
function lab(r: number, g: number, b: number): Lab {
  const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [f(r), f(g), f(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** A little lighter or darker is still the same colour; a different tint is not. */
const apart = (a: Lab, b: Lab) => 0.45 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const SHADES = NAMES.flatMap((n, i) => n.shades.map((hex) => ({ i, at: lab(...rgb(hex)), borderOnly: n.borderOnly })));
function nearest(c: Lab, alsoBorders: boolean) {
  let best = 0;
  let least = Infinity;
  for (const s of SHADES) {
    if (s.borderOnly && !alsoBorders) continue;
    const d = apart(c, s.at);
    if (d < least) [least, best] = [d, s.i];
  }
  return best;
}

/** What a colour is called when only its shade is known. */
export const nameFor = (hex: string) => NAMES[nearest(lab(...rgb(hex)), true)].name;

/** Which filter button a colour belongs to: by its name when that says it ("Dark green"), otherwise by its shade. */
export function familyOf({ name, hex }: Colour): Family {
  const said = familyByName(name);
  return said ?? NAMES[nearest(lab(...rgb(hex)), true)].family;
}

/** "Rani pink" → Pink. Also keeps older links such as /shop?colour=Rani%20Pink working. */
export function familyByName(name: string): Family | undefined {
  const words = name.trim().toLowerCase();
  const exact = NAMES.find((n) => n.name.toLowerCase() === words) ?? NAMES.find((n) => new RegExp(`\\b${n.name.toLowerCase()}\\b`).test(words));
  return exact?.family ?? FAMILIES.find((f) => new RegExp(`\\b${f.name.toLowerCase()}\\b`).test(words))?.name;
}

/** Pixels are first sorted by tint, so the folds and the lit parts of one cloth stay together. */
const TINTS = 24;
const [EARTH, CREAM, WHITE, GREY, BLACK] = [24, 25, 26, 27, 28];
/** How much each plain group counts: walls, floors, skin and wood are usually plain, sarees less often. */
const TRUST: Record<number, number> = { [EARTH]: 0.6, [CREAM]: 0.6, [WHITE]: 0.6, [GREY]: 0.7, [BLACK]: 0.6 };

const tintOf = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
function groupOf(c: Lab) {
  const light = c[0];
  const strength = Math.hypot(c[1], c[2]);
  const tint = tintOf(c);
  if (light > 0.8 && strength < 0.075 && tint > 50 && tint < 115) return strength < 0.014 ? WHITE : CREAM;
  // Pale blues and lilacs are weak tints too, while a weak warm tint is usually just a grey wall in the sun.
  if (strength < (light < 0.3 ? 0.018 : tint > 150 && tint < 350 ? 0.022 : 0.03)) return light > 0.86 ? WHITE : light > 0.34 ? GREY : BLACK;
  // Skin, wood, jute, brown and beige.
  if (tint > 32 && tint < 96 && strength < 0.105 && light < 0.86) return EARTH;
  return Math.floor(tint / (360 / TINTS)) % TINTS;
}

/**
 * The saree's main colour in a photo, and a second one if it covers a good part of the cloth.
 *
 * The saree fills the middle, so a colour found mostly around the edges is taken as the background.
 */
export function coloursIn(pixels: ArrayLike<number>, width: number, height: number): Colour[] {
  const middle = new Float64Array(29);
  const edge = new Float64Array(29);
  const seen: { group: number; at: Lab; rgb: [number, number, number]; w: number }[] = [];
  let inMiddle = 0;
  let onEdge = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (pixels[p + 3] < 128) continue;
      const colour: [number, number, number] = [pixels[p], pixels[p + 1], pixels[p + 2]];
      const at = lab(...colour);
      const group = groupOf(at);
      const across = Math.abs((x + 0.5) / width - 0.5) * 2;
      const down = Math.abs((y + 0.5) / height - 0.54) * 2;
      if (across > 0.84 || down > 0.94) {
        edge[group]++;
        onEdge++;
      }
      // Counts most in the middle of the picture and fades towards the sides.
      const w = Math.exp(-2.6 * across * across - 1.1 * down * down);
      middle[group] += w;
      inMiddle += w;
      seen.push({ group, at, rgb: colour, w });
    }
  }
  if (!inMiddle) return [];

  // One cloth spreads over neighbouring tints, so each tint is judged together with the ones beside it.
  // A cream saree is partly beige in the shade, so those two go together as well.
  const around = (of: Float64Array, g: number) => (g < TINTS ? of[(g + TINTS - 1) % TINTS] + of[g] + of[(g + 1) % TINTS] : g === EARTH || g === CREAM ? of[EARTH] + of[CREAM] : of[g]);
  const rank = (background: number) =>
    Array.from(middle, (own, g) => ({ g, own, score: Math.max(0, around(middle, g) / inMiddle - (background * around(edge, g)) / Math.max(1, onEdge)) * (TRUST[g] ?? 1) }))
      .filter((r) => r.own > 0)
      .sort((x, y) => y.score - x.score || y.own - x.own);
  let ranked = rank(0.75);
  // A close-up of the cloth has the same colour in the middle and at the edges.
  if (ranked[0].score < 0.06) ranked = rank(0);
  const near = (g: number, h: number, by: number) => g === h || (Math.min(g, h) === EARTH && Math.max(g, h) === CREAM) || (g < TINTS && h < TINTS && Math.min(Math.abs(g - h), TINTS - Math.abs(g - h)) <= by);

  const nameGroup = (g: number): Colour => {
    // Shadows in the folds say little about the colour, so the darker part is left out.
    const all = seen.filter((s) => near(s.group, g, 1));
    const central = all.filter((s) => s.w > 0.45);
    const cloth = (central.length > 40 ? central : all).sort((x, y) => x.at[0] - y.at[0]);
    const lit = cloth.slice(Math.floor(cloth.length * 0.25), Math.max(1, Math.ceil(cloth.length * 0.9)));
    const total = lit.reduce((n, s) => n + s.w, 0);
    const mean = [0, 1, 2].map((i) => lit.reduce((n, s) => n + s.rgb[i] * s.w, 0) / total) as [number, number, number];
    return { name: NAMES[nearest(lab(...mean), false)].name, hex: `#${mean.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}` };
  };
  const [first] = ranked;
  const second = ranked.find((r) => r.g < TINTS && !near(r.g, first.g, 2) && r.score > 0.12 && r.score > first.score * 0.35);
  const main = nameGroup(first.g);
  const other = second && nameGroup(second.g);
  return other && familyOf(other) !== familyOf(main) ? [main, other] : [main];
}

/** The address of a colour's own page: /sarees/pink */
export const colourPath = (family: string) => family.toLowerCase();
export const colourFromPath = (path: string) => FAMILIES.find((f) => colourPath(f.name) === path)?.name;

/** The filter's buttons for these sarees. "main" counts only each saree's own colour, not its border. */
export function familiesOf(sarees: { colours: Colour[] }[], which: "main" | "all") {
  const here = new Set(sarees.flatMap((s) => (which === "main" ? s.colours.slice(0, 1) : s.colours).map(familyOf)));
  return FAMILIES.filter((f) => here.has(f.name));
}

/** The usual shade for a name, for when no photo has been measured. */
export const hexFor = (name: string) => {
  const words = name.trim().toLowerCase();
  return NAMES.find((n) => n.name.toLowerCase() === words)?.shades[0] ?? FAMILIES.find((f) => f.name === familyByName(name))?.hex;
};

/** Pairs that people and cameras mix up. When the two ways of looking pick one each, the measured shade decides. */
const TWINS = [["Navy", "Royal Blue"], ["Lilac", "Onion Pink"], ["Maroon", "Wine"], ["Teal", "Peacock Blue"], ["Cream", "White"], ["Mustard", "Yellow"], ["Green", "Bottle Green"], ["Green", "Parrot Green"], ["Orange", "Rust"]];

/** Puts together what the AI says it sees and what was measured in the photo. Either one can be missing. */
export function agree(said: { main?: string; border?: string } | null, measured: Colour[]): Colour[] {
  const known = (name?: string) => NAMES.find((n) => n.name.toLowerCase() === name?.trim().toLowerCase());
  const main = known(said?.main);
  if (!main || main.borderOnly) return measured.slice(0, 2);
  const near = measured.find((m) => m.name === main.name || TWINS.some((t) => t.includes(m.name) && t.includes(main.name)) || familyOf(m) === main.family);
  const first = near ?? { name: main.name, hex: main.shades[0] };
  const border = known(said?.border);
  return [first, ...(border && border.family !== familyOf(first) ? [{ name: border.name, hex: border.shades[0] }] : [])];
}
