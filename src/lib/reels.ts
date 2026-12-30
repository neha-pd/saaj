/**
 * Reels on the website.
 *
 * With SAAJ's Instagram connected (dashboard → Settings), new reels arrive by themselves,
 * grouped by hashtag (server/src/instagram.ts). Until then this short list is shown.
 */
export type Reel = {
  code: string;
  title: string;
  poster: string;
  /** Groups it belongs to, e.g. ["exhibition"] */
  tags: string[];
  /** Missing when Instagram keeps the video back: a tap then opens the reel on Instagram. */
  video?: string;
  /** Uploaded by staff without its song, so there is no sound to turn on. */
  silent?: boolean;
  postedAt?: string;
  /** A stall or an offer that is over: shown with its month, so nobody takes it for a current one. */
  past?: boolean;
  /** The saree it shows: its price and an Add button go under the reel. */
  saree?: string;
};
export type ReelGroup = { tag: string; label: string };

export const reelList: Reel[] = [
  { code: "DYJ5ljGIKVg", title: "Choosing together at the SAAJ stall", poster: "/ig/stall-shoppers.jpg", tags: ["exhibition"] },
  { code: "DfJmPtNIr8o", title: "Two more days to shop", poster: "/ig/exhibition-two-days.jpg", tags: ["exhibition"] },
  { code: "DfEIuIJIGOC", title: "We are at Tarang Utsav, Ponda", poster: "/ig/tarang-utsav.jpg", tags: ["exhibition"] },
  { code: "De8ikSAI4GQ", title: "SAAJ Diwali Special", poster: "/ig/diwali-special.jpg", tags: ["exhibition"] },
  { code: "DezK1YUIDeo", title: "Diwali exhibition, stall 70", poster: "/ig/diwali-exhibition.jpg", tags: ["exhibition"] },
];

const month = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
export const reelMonth = (r: Reel) => (r.past && r.postedAt ? month.format(new Date(r.postedAt)) : "");

export const reelPermalink = (code: string) => `https://www.instagram.com/reel/${code}/`;
