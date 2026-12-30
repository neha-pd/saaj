/**
 * The home page the team arranges in the dashboard (Website). Used by the website, the dashboard and the server.
 * Whatever hasn't been changed comes from HOME below, so a new shop already looks finished.
 */
export const SECTIONS = ["hero", "fabrics", "fresh", "prices", "reels", "customers", "stalls", "about"] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_NAMES: Record<Section, string> = {
  hero: "Big photo and price tags", fabrics: "Shop by fabric", fresh: "New sarees", prices: "Price boxes",
  reels: "Reels that sell", customers: "Customers", stalls: "Stalls", about: "About Sneha",
};

/** A price tag on the big photo. x and y are in percent of the photo. The price always comes from the saree. */
export type Tag = { slug: string; x: number; y: number };
export type Stall = { town: string; place: string; days: string };
export type HomeContent = {
  photo: string; title: string; text: string; button: string; buttonLink: string; tags: Tag[];
  /** From top to bottom. `off` ones keep their place and stay hidden. */
  order: Section[]; off: Section[];
  /** Fabrics come from the sarees by themselves. These only change a picture (fabric → saree) or hide one. */
  fabricPictures: Record<string, string>; fabricsOff: string[];
  freshTitle: string; /** Empty = the newest sarees, by themselves. */ freshPicks: string[];
  /** "Under low", "low to high" and "Above high". The shop's price filter uses the same amounts. */
  low: number; high: number;
  reelsTitle: string; customersTitle: string;
  stallsTitle: string; /** Stalls that are over. The next one is an exhibition notice shown on the home page. */ stalls: Stall[];
  aboutTitle: string; aboutText: string; aboutPhoto: string;
};

export const HOME: HomeContent = {
  photo: "/site/h-veranda.webp",
  title: "Handloom sarees, picked by hand in Goa",
  text: "From Sanquelim to your door, anywhere in India.",
  button: "Shop all sarees",
  buttonLink: "/shop",
  tags: [
    { slug: "midnight-navy-zari-buti-saree", x: 24, y: 46 },
    { slug: "peacock-blue-motif-pallu-saree", x: 65, y: 57 },
    { slug: "lilac-tonal-embroidered-saree", x: 84, y: 36 },
  ],
  order: [...SECTIONS],
  off: [],
  fabricPictures: {},
  fabricsOff: [],
  freshTitle: "New in",
  freshPicks: [],
  low: 2000,
  high: 3000,
  reelsTitle: "Watch it, then buy it",
  customersTitle: "Ladies who bought from us",
  stallsTitle: "Touch them at a stall",
  // From SAAJ's own Instagram posts.
  stalls: [
    { town: "Ponda", place: "Rukmini Hall, table 8", days: "12 and 13 December 2026" },
    { town: "Panjim", place: "Garcia de Orta Garden, stall 24", days: "4 to 6 November 2026" },
    { town: "Ponda", place: "Kranti Maidan", days: "28 October to 1 November 2026" },
    { town: "Mapusa", place: "Pragati Sankul Hall, stall 33", days: "11 to 14 October 2026" },
  ],
  aboutTitle: "Picked by Sneha",
  aboutText: "Sneha Desai runs SAAJ from Sanquelim, Goa. If you can't decide, ask for more photos or a video of any saree.",
  aboutPhoto: "/site/h-hands.webp",
};

/** What was saved, completed with the built-in values. Sections added later come at the end, never lost. */
export function homeWithDefaults(saved: Partial<HomeContent> | null | undefined): HomeContent {
  const home = { ...HOME, ...Object.fromEntries(Object.entries(saved ?? {}).filter(([, v]) => v !== "" && v != null)) } as HomeContent;
  const order = home.order.filter((s, i, all) => (SECTIONS as readonly string[]).includes(s) && all.indexOf(s) === i);
  return { ...home, order: [...order, ...SECTIONS.filter((s) => !order.includes(s))], off: home.off.filter((s) => (SECTIONS as readonly string[]).includes(s)) };
}

export type PriceBand = { id: "under" | "between" | "above"; label: string; test: (price: number) => boolean };
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const priceBands = ({ low, high }: Pick<HomeContent, "low" | "high">): PriceBand[] => [
  { id: "under", label: `Under ${inr(low)}`, test: (p) => p < low },
  { id: "between", label: `${inr(low)} to ${inr(high)}`, test: (p) => p >= low && p <= high },
  { id: "above", label: `Above ${inr(high)}`, test: (p) => p > high },
];
