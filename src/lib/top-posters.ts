/**
 * Full-width posters at the very top of the home page. While one is showing, it stands in for the big photo with price tags.
 * The server writes them into the page (so nothing flashes) and the website and dashboard draw the same thing: all three use topPostersHtml.
 */
export type TopPoster = {
  id: string;
  /** words: our letters over a photo, which fits every screen. picture: a finished poster that already says everything, shown whole. */
  kind: "words" | "picture";
  photo: string; /** Another picture for phones. Empty = the same one. */ phonePhoto: string;
  title: string; line: string; highlight: string; place: string; timing: string;
  /** Written on the poster. It leaves the site after the last day. */
  startsOn: string; endsOn: string;
  /** Goes up on this day. Empty = at once. */ showFrom: string;
  button: string; buttonLink: string;
  side: "left" | "center" | "right";
  /** Which part of a tall photo stays in view on wide screens: 0 = top, 100 = bottom. */
  focus: number;
  /** Width of the picture for each unit of height, so a finished poster gets its room before it has loaded. 0 = not known. */
  ratio: number;
  active: boolean;
};
/** Working out what a visitor gets is the server's job: this is what is left of it. */
export type ShownPoster = Omit<TopPoster, "active" | "showFrom">;

export const NEW_POSTER: Omit<TopPoster, "id"> = {
  kind: "words", photo: "", phonePhoto: "", title: "", line: "", highlight: "", place: "", timing: "", startsOn: "", endsOn: "", showFrom: "", button: "Shop sarees", buttonLink: "/shop", side: "left", focus: 40, ratio: 0, active: true,
};
export const MOST_POSTERS = 6;

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The sizes a photo is kept in: SAAJ's own pictures have four, photos the team added have two. */
export const photoSizes = (src: string) =>
  (src.startsWith("/site/") ? [480, 828, 1200, 1920].map((w) => `${src.replace(/\.webp$/, `-${w}.webp`)} ${w}w`) : [`${src}?w=828 720w`, `${src}?w=1920 1800w`]).join(", ");
const plain = (src: string) => (src.startsWith("/site/") ? src : `${src}?w=1200`);

const days = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
/** "28 Oct to 1 Nov", "9 to 12 Jan", "Until 14 Jan" */
export function dayRange({ startsOn, endsOn }: { startsOn: string; endsOn: string }) {
  const show = (d: string) => days.format(new Date(`${d}T00:00:00Z`));
  if (startsOn && endsOn && startsOn !== endsOn) return `${startsOn.slice(0, 7) === endsOn.slice(0, 7) ? Number(startsOn.slice(8)) : show(startsOn)} to ${show(endsOn)}`;
  return startsOn ? show(startsOn) : endsOn ? `Until ${show(endsOn)}` : "";
}

function one(p: ShownPoster, i: number, all: number) {
  const outside = p.buttonLink.startsWith("https://") ? ' target="_blank" rel="noopener noreferrer"' : "";
  const link = p.buttonLink ? ` href="${esc(p.buttonLink)}"${outside}` : "";
  const heading = i === 0 ? "h1" : "h2";
  const says = [dayRange(p), p.timing].filter(Boolean).join(", ");
  // The first poster is the biggest thing on the page, so the browser fetches it first. The others wait.
  const load = i === 0 ? 'fetchpriority="high"' : 'loading="lazy"';
  const img = (cls: string, alt: string) =>
    `<picture class="${cls}">${p.phonePhoto ? `<source media="(max-width:899px)" srcset="${esc(photoSizes(p.phonePhoto))}" sizes="100vw">` : ""}<img src="${esc(plain(p.photo))}" srcset="${esc(photoSizes(p.photo))}" sizes="100vw" alt="${esc(alt)}" ${load} decoding="async" draggable="false" style="object-position:50% ${Number(p.focus) || 0}%"></picture>`;
  const label = all > 1 ? ` role="group" aria-label="${i + 1} of ${all}"` : "";
  if (p.kind === "picture") {
    const all_words = [p.highlight, p.title, p.line, says, p.place].filter(Boolean).join(". ");
    const whole = `<span class="sj-tp-blur" aria-hidden="true" style="background-image:url('${esc(p.photo.startsWith("/site/") ? p.photo.replace(/\.webp$/, "-480.webp") : `${p.photo}?w=480`)}')"></span>${img("sj-tp-whole", all_words)}`;
    return `<article class="sj-tp sj-tp-pic"${label}${Number(p.ratio) > 0 ? ` style="--r:${Number(p.ratio)}"` : ""}><${heading} class="sr-only">${esc(p.title)}</${heading}>${link ? `<a${link}>${whole}</a>` : whole}</article>`;
  }
  return `<article class="sj-tp sj-tp-${p.side}"${label}>${img("sj-tp-photo", "")}<div class="sj-tp-say">${p.highlight ? `<p class="sj-tp-mark">${esc(p.highlight)}</p>` : ""}<${heading}>${esc(p.title)}</${heading}>${p.line ? `<p class="sj-tp-line">${esc(p.line)}</p>` : ""}${says || p.place ? `<p class="sj-tp-when">${[says, p.place].filter(Boolean).map(esc).join("<br>")}</p>` : ""}${p.button && link ? `<a class="btn sj-btn"${link}>${esc(p.button)}</a>` : ""}</div></article>`;
}

const arrow = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

export function topPostersHtml(list: ShownPoster[]) {
  if (!list.length) return "";
  const n = list.length;
  const bar = n < 2 ? "" : `<div class="sj-tp-bar"><button type="button" data-tp="back" aria-label="Poster before">${arrow}</button><span aria-hidden="true">${list.map((_, i) => `<i${i === 0 ? ' class="sj-on"' : ""}></i>`).join("")}</span><button type="button" data-tp="next" aria-label="Next poster">${arrow}</button><button type="button" data-tp="pause" aria-label="Stop the posters from moving" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path class="sj-tp-two" d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/><path class="sj-tp-go" d="M8 5l11 7-11 7z"/></svg></button></div>`;
  return `<div class="sj-tp-rail"${n > 1 ? ' tabindex="0"' : ""}>${list.map((p, i) => one(p, i, n)).join("")}</div>${bar}`;
}
