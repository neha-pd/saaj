/**
 * Sorts a reel by the words in its caption, for the many captions without one of the chosen hashtags:
 * "Happy customer" is a review, "Stall no 24" an exhibition, "Lotus butta Maheshwari silk" a new saree.
 * Checked against SAAJ's own 60 newest captions (30 December 2026).
 */
const RULES: { tag: string; words: RegExp }[] = [
  { tag: "review", words: /\breviews?\b|happy (customer|client)|clients? diar|satisf|thank(s| you)[^.!\n]{0,40}\b(dear|love|support|appreciat|sharing)|love and (support|appreciation)|testimonial|feedback|souls we get to meet|blessed us|ladies happy/i },
  { tag: "exhibition", words: /exhibit|\bstall\b|\btable no\b|\bpop[- ]?up\b|(visit|meet|join) us|(coming|heading|back) (back )?to\b|we are (here|coming)|\bday ?-? ?\d|\blast (\w+ )?days?\b|days? (left|more)|\bmela\b|baza+r|\b(hall|garden|maidan|bhavan|academy)\b/i },
  { tag: "newarrival", words: /sarees?\b|collection|maheshwari|paithani|chanderi|jamdhani|jamdani|kota doria|mul cotton|tissue|handloom|butt?i\b|pallu/i },
];

/** Dates, stalls and prices go stale: "Stall 89 this weekend" or "now at 1500/-" helps nobody two months later. */
const SOON_OVER = /\bsale\b|\boffers?\b|% ?off|\d\/-|\u20b9 ?\d|\brs\.? ?\d|free shipping|affordable price|last (\w+ )?days?|tom[ao]rr?ow|this weekend/i;
const OFFER_DAYS = 30;
const STALL_DAYS = 16; // announced up to two weeks ahead

/** Hashtags are the same on every post ("#handloomsarees"), so they say nothing about this one. */
const said = (caption: string) => caption.replace(/#[\p{L}\p{N}_]+/gu, " ").replace(/@[\w.]+/g, " ");

/** A stall that is over, or an offer that has ended. Such reels come last on the site, with their month. */
export function isPast(group: string, caption: string, postedAt: string, today = Date.now()) {
  const age = (today - Date.parse(postedAt)) / 86_400_000;
  return group === "exhibition" ? age > STALL_DAYS : age > OFFER_DAYS && SOON_OVER.test(said(caption));
}

export function groupByWords(caption: string, postedAt: string, today = Date.now()): string | null {
  const words = said(caption);
  const tag = RULES.find((r) => r.words.test(words))?.tag ?? null;
  if (!tag) return null;
  return isPast(tag, caption, postedAt, today) ? null : tag;
}
