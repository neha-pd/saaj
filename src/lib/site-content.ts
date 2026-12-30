"use client";

/**
 * Website content the team changes in the dashboard (Website tab). Empty values mean
 * "use the built-in one". The server writes the first screen into the home page and leaves the
 * same values in #saaj-site, so what React draws first matches what the visitor already sees.
 */
import { useSyncExternalStore } from "react";
import { useCatalogue } from "./live-catalogue";
import { HOME, homeWithDefaults, type HomeContent } from "./home-content";
import type { CollectionSlug } from "./products";

export type HeroContent = { title: string; accent: string; text: string; button: string; buttonLink: string; photoPhone: string; photoComputer: string; words: "light" | "dark" };
export type PictureSlot = CollectionSlug | "ordering";
export type Notice = {
  id: string; title: string; message: string; place: string; timing: string; startsOn: string; endsOn: string; photo: string;
  buttonLabel: string; buttonLink: string; inPopup: boolean; inBar: boolean; inHome: boolean;
  /** The photo is a finished poster: show it whole, it already says everything. */
  isPoster: boolean;
};
export type SiteContent = { slides: HeroContent[]; pictures: Partial<Record<PictureSlot, string>>; notices: Notice[]; home: HomeContent };

export const HERO: HeroContent = {
  title: "Handloom sarees,", accent: "chosen with love", text: "From Sanquelim, Goa to your door, anywhere in India.", button: "Shop sarees", buttonLink: "/shop",
  photoPhone: "/site/hero-tall.webp", photoComputer: "/site/hero-wide.webp", words: "light",
};
/** Shown until the team makes its own slides. */
const BUILT_IN: HeroContent[] = [
  HERO,
  { title: "Festive sarees,", accent: "ready to glow", text: "Silver zari and Paithani-style pallus for the evenings that matter.", button: "Shop festive", buttonLink: "/shop?collection=festive-edit", photoPhone: "/site/hero-tall-festive.webp", photoComputer: "/site/b-festive.webp", words: "light" },
  { title: "Everyday sarees,", accent: "easy to love", text: "Light, soft drapes you can wear from morning coffee to dinner.", button: "Shop everyday", buttonLink: "/shop?collection=everyday-elegance", photoPhone: "/site/hero-tall-everyday.webp", photoComputer: "/site/b-everyday.webp", words: "dark" },
];
export const PICTURES: Record<PictureSlot, string> = {
  "new-arrivals": "/site/p-rani.webp", "festive-edit": "/site/b-festive.webp", "zari-and-buti": "/site/k-zari.webp", embroidered: "/site/k-embroidered.webp",
  "everyday-elegance": "/site/b-everyday.webp", ordering: "/site/s-folded.webp",
};

export const withDefaults = (hero?: Partial<HeroContent>): HeroContent =>
  Object.fromEntries((Object.keys(HERO) as (keyof HeroContent)[]).map((k) => [k, hero?.[k] || HERO[k]])) as HeroContent;

export const BLANK_SLIDE: HeroContent = { title: "", accent: "", text: "", button: "", buttonLink: "", photoPhone: "", photoComputer: "", words: "light" };
const EMPTY: SiteContent = { slides: [BLANK_SLIDE], pictures: {}, notices: [], home: HOME };

const untouched = (h: HeroContent) => Object.entries(h).every(([k, v]) => (k === "words" ? v === "light" : v === ""));
/** What the first screen shows: the team's slides, or the built-in three while they haven't made any. */
export const slidesToShow = (slides: HeroContent[]) => (slides.length === 1 && untouched(slides[0]) ? BUILT_IN : slides.map(withDefaults));
let written: SiteContent | undefined;

/** Reads what the server put in the page. Only the browser has it; the build sees nothing. */
function fromPage() {
  if (written) return written;
  const tag = document.getElementById("saaj-site");
  try {
    written = tag ? { ...EMPTY, ...(JSON.parse(tag.textContent ?? "") as Partial<SiteContent>) } : EMPTY;
  } catch {
    written = EMPTY;
  }
  return written;
}
const never = () => () => {};

export function useSiteContent(): SiteContent {
  const live = useCatalogue().site;
  const page = useSyncExternalStore(never, fromPage, () => (typeof document === "undefined" ? EMPTY : fromPage()));
  return live ? { ...live, home: homeWithDefaults(live.home) } : page;
}
/** The home page as the team arranged it. */
export const useHome = () => useSiteContent().home;

const days = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
/** "28 Oct to 1 Nov", "9 to 12 Jan" */
export function dateRange({ startsOn, endsOn }: Pick<Notice, "startsOn" | "endsOn">) {
  const show = (d: string) => days.format(new Date(`${d}T00:00:00Z`));
  if (startsOn && endsOn && startsOn !== endsOn) return `${startsOn.slice(0, 7) === endsOn.slice(0, 7) ? Number(startsOn.slice(8)) : show(startsOn)} to ${show(endsOn)}`;
  return startsOn ? show(startsOn) : endsOn ? `Until ${show(endsOn)}` : "";
}
export const isOutside = (href: string) => href.startsWith("https://");
