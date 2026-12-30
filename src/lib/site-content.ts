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

export type PictureSlot = CollectionSlug | "ordering";
export type Notice = {
  id: string; title: string; message: string; place: string; timing: string; startsOn: string; endsOn: string; photo: string;
  buttonLabel: string; buttonLink: string; inPopup: boolean; inBar: boolean; inHome: boolean;
  /** The photo is a finished poster: show it whole, it already says everything. */
  isPoster: boolean;
};
export type SiteContent = { pictures: Partial<Record<PictureSlot, string>>; notices: Notice[]; home: HomeContent };

export const PICTURES: Record<PictureSlot, string> = {
  "new-arrivals": "/site/s-paithani-pallu.webp", "festive-edit": "/site/s-peacock-pallu.webp", "zari-and-buti": "/site/s-lotuspallu-pallu.webp", embroidered: "/site/k-embroidered.webp",
  "everyday-elegance": "/site/s-polka-pallu.webp", ordering: "/site/s-folded.webp",
};

const EMPTY: SiteContent = { pictures: {}, notices: [], home: HOME };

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
