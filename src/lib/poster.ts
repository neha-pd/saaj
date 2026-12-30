/**
 * Draws SAAJ's posters in the browser: big words, a picture, the official logo, and a navy strip with when, where and a QR code.
 * Nothing is sent anywhere. Words shrink until they fit, so long titles never run off the poster.
 */
import qrcode from "qrcode-generator";
import { asset } from "./asset";
import { whatsappLink } from "./format";
import { site } from "./site";
import { dateRange } from "./site-content";

export type Look = "parrots" | "peacock" | "gold" | "marigold" | "zari" | "stall" | "photo";
export type Ground = "sun" | "mint" | "blush" | "coral" | "sky";
export type Shape = "post" | "story" | "square" | "print";
export type PosterWords = { title: string; line: string; highlight: string; dates: string; timing: string; place: string };
export type PosterPlan = { look: Look; ground: Ground; shape: Shape; photo: string; words: PosterWords; /** The offer itself is the headline. */ big: boolean; qr: { url: string; label: string } | null; /** For the website: its popup has a close button in the top right corner, so the logo goes to the left. */ popup?: boolean };

/** `ground` is the colour around a saree in an arch. Without one, the picture fills the poster itself. */
export const LOOKS: { id: Look; name: string; src: string; ground?: Ground }[] = [
  { id: "parrots", name: "Parrots", src: "/site/s-paithani-pallu.webp", ground: "sun" },
  { id: "peacock", name: "Peacock blue", src: "/site/s-peacock-pallu.webp", ground: "blush" },
  { id: "gold", name: "Gold bands", src: "/site/s-bigborder-pallu.webp", ground: "mint" },
  { id: "marigold", name: "Marigold", src: "/site/poster-navy.webp" },
  { id: "zari", name: "Zari border", src: "/site/poster-rani.webp" },
  { id: "stall", name: "Our stall", src: "/site/poster-stall.webp" },
];
export const GROUNDS: { id: Ground; name: string; colour: string }[] = [
  { id: "sun", name: "Gold", colour: "#edc468" },
  { id: "mint", name: "Mint", colour: "#c9e0d2" },
  { id: "blush", name: "Blush", colour: "#f4dad8" },
  { id: "coral", name: "Coral", colour: "#e6a493" },
  { id: "sky", name: "Sky", colour: "#bccfe0" },
];
export const SHAPES: { id: Shape; name: string; w: number; h: number }[] = [
  { id: "post", name: "Instagram post", w: 1080, h: 1350 },
  { id: "story", name: "Story or Status", w: 1080, h: 1920 },
  { id: "square", name: "Square", w: 1080, h: 1080 },
  { id: "print", name: "A4 to print", w: 2480, h: 3508 },
];
export type Kind = "event" | "new" | "offer";
/** The picture each kind starts with. */
export const START: Record<Kind, Look> = { event: "stall", new: "parrots", offer: "gold" };
export const groundOf = (look: Look): Ground => LOOKS.find((l) => l.id === look)?.ground ?? "sun";

export const CODES = {
  site: { name: "Our website", url: site.url, label: "Scan to shop" },
  instagram: { name: "Instagram", url: site.instagram.url, label: "Scan to follow" },
  whatsapp: { name: "WhatsApp", url: whatsappLink("Hello SAAJ!"), label: "Scan to chat" },
} as const;
export type Code = keyof typeof CODES | "none";

/** A poster asked for in chat (server/src/poster-maker.ts). */
export type Asked = { kind: Kind; look?: Look; ground?: Ground; shape: Shape; photo: string; code: Code; forPopup?: boolean; title: string; line: string; highlight: string; place: string; timing: string; startsOn: string; endsOn: string };
export function planFor(a: Asked): PosterPlan {
  const look = a.look ?? (a.photo ? "photo" : START[a.kind]);
  return {
    look, ground: a.ground ?? groundOf(look), shape: a.shape, photo: a.photo, big: a.kind === "offer", popup: a.forPopup, qr: a.code === "none" ? null : CODES[a.code],
    words: { title: a.title, line: a.line, highlight: a.highlight, dates: dateRange(a), timing: a.timing, place: a.place },
  };
}

/** Does this look sit on a colour that can be chosen? */
export const onColour = (look: Look) => look === "photo" || Boolean(LOOKS.find((l) => l.id === look)?.ground);

const NAVY = "#10233f", RANI = "#a01050", GOLD = "#edc468", PALE = "#eedcae";

const pictures = new Map<string, Promise<HTMLImageElement>>();
function picture(src: string) {
  let loading = pictures.get(src);
  if (!loading) {
    const img = new Image();
    img.src = asset(src);
    loading = img.decode().then(() => img);
    loading.catch(() => pictures.delete(src));
    pictures.set(src, loading);
  }
  return loading;
}

/** Next.js gives the site's font a made-up name, so ask the page what it is called. */
async function letters() {
  const family = `${getComputedStyle(document.documentElement).getPropertyValue("--font-anek").trim() || "system-ui"}, system-ui, sans-serif`;
  const fonts = {
    big: (size: number) => `800 expanded ${size}px ${family}`,
    bold: (size: number) => `750 semi-expanded ${size}px ${family}`,
    plain: (size: number) => `600 ${size}px ${family}`,
  };
  await Promise.all(Object.values(fonts).map((f) => document.fonts.load(f(40), "SAAJ 0123").catch(() => {})));
  return fonts;
}

type Block = { text: string; font: (size: number) => string; size: number; leading: number; colour: string; before: number; /** At most this many lines; `rather` is tried first, at larger sizes. */ lines: number; rather?: number; pill?: string; /** Small words stop shrinking here, so they can still be read. */ least?: number };
type Region = { x: number; y: number; w: number; h: number; align?: "left" | "center"; middle?: boolean };

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}
/** Same number of lines, but none left with a single short word. */
function balance(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const best = wrap(ctx, text, width);
  let [low, high] = [width / best.length, width];
  while (high - low > 4) {
    const mid = (low + high) / 2;
    if (wrap(ctx, text, mid).length > best.length) low = mid;
    else high = mid;
  }
  return wrap(ctx, text, high);
}

/** Writes blocks under each other as large as the region allows, and says where they end. */
function stack(ctx: CanvasRenderingContext2D, blocks: Block[], r: Region, u: number) {
  const lay = (k: number) => {
    let height = 0;
    let fits = true;
    const items = blocks.map((b, i) => {
      const size = b.size * u * Math.max(k, b.least ?? 0);
      ctx.font = b.font(size);
      const cap = ctx.measureText("H").actualBoundingBoxAscent;
      const room = b.pill ? r.w - size * 1.4 : r.w;
      const lines = balance(ctx, b.text, room);
      if (lines.length > (k > 0.72 ? (b.rather ?? b.lines) : b.lines) || lines.some((l) => ctx.measureText(l).width > room)) fits = false;
      const top = height + (i ? b.before * u * k : 0);
      height = top + (b.pill ? cap + size * 0.9 : cap + (lines.length - 1) * size * b.leading + size * 0.2);
      return { b, size, cap, lines, top };
    });
    return { items, height, fits: fits && height <= r.h };
  };
  let k = 1.4;
  let plan = lay(k);
  while (!plan.fits && k > 0.3) plan = lay((k -= 0.03));

  const y0 = r.y + (r.middle ? Math.max(0, (r.h - plan.height) / 2) : 0);
  ctx.textBaseline = "alphabetic";
  for (const { b, size, cap, lines, top } of plan.items) {
    ctx.font = b.font(size);
    if (b.pill) {
      const w = ctx.measureText(b.text).width + size * 1.4;
      const x = r.align === "center" ? r.x + (r.w - w) / 2 : r.x;
      ctx.fillStyle = b.pill;
      ctx.beginPath();
      ctx.roundRect(x, y0 + top, w, cap + size * 0.9, size * 0.28);
      ctx.fill();
      ctx.fillStyle = b.colour;
      ctx.textAlign = "left";
      ctx.fillText(b.text, x + size * 0.7, y0 + top + size * 0.45 + cap);
      continue;
    }
    ctx.fillStyle = b.colour;
    ctx.textAlign = r.align ?? "left";
    lines.forEach((l, n) => ctx.fillText(l, r.align === "center" ? r.x + r.w / 2 : r.x, y0 + top + cap + size * b.leading * n));
  }
  return y0 + plan.height;
}

/** Fills a box with a photo, keeping the top of it: that's where faces are. */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [sw, sh] = [w / scale, h / scale];
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, 0, sw, sh, x, y, w, h);
}

function drawQr(ctx: CanvasRenderingContext2D, url: string, x: number, y: number, size: number) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const at = (i: number) => Math.round((i * size) / n);
  ctx.fillStyle = NAVY;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(Math.round(x) + at(c), Math.round(y) + at(r), at(c + 1) - at(c), at(r + 1) - at(r));
}

export async function drawPoster(canvas: HTMLCanvasElement, plan: PosterPlan, live: () => boolean = () => true) {
  const { w: W, h: H } = SHAPES.find((s) => s.id === plan.shape)!;
  const look = plan.look === "photo" && !plan.photo ? "parrots" : plan.look;
  const [img, logo, { big, bold, plain }] = await Promise.all([picture(look === "photo" ? plan.photo : LOOKS.find((l) => l.id === look)!.src), picture("/brand/saaj-logo.webp"), letters()]);
  if (!live()) return;
  const u = W / 1080;
  const { title, line, highlight, dates, timing, place } = plan.words;
  const event = Boolean(dates || timing || place);
  const strip = { post: 268, story: 330, square: 236, print: 290 }[plan.shape] * u;
  const area = H - strip;
  const pad = 60 * u;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";

  const coloured = onColour(look);
  const words = (ink: string, second: string, pill: string, pillInk: string, narrow = false) =>
    ([
      highlight && plan.big && { text: highlight, font: big, size: 190, leading: 0.9, colour: ink, before: 0, lines: 2 },
      highlight && !plan.big && { text: highlight, font: bold, size: 40, leading: 1, colour: pillInk, before: 0, lines: 1, pill, least: 0.75 },
      title && { text: title, font: big, size: plan.big && highlight ? 76 : 122, leading: 0.94, colour: ink, before: plan.big ? 40 : 34, lines: narrow ? 5 : 3, rather: narrow ? 4 : 2 },
      line && { text: line, font: plain, size: 46, leading: 1.14, colour: second, before: 30, lines: narrow ? 5 : 3, least: 0.72 },
    ] as (Block | "" | false)[]).filter((b): b is Block => Boolean(b));

  const coin = (plan.shape === "square" ? 138 : 160) * u;
  const medal = (x: number, y: number) => ctx.drawImage(logo, x, y, coin, coin);

  if (coloured) {
    ctx.fillStyle = GROUNDS.find((g) => g.id === plan.ground)!.colour;
    ctx.fillRect(0, 0, W, area);
    medal(plan.popup ? pad : W - pad - coin, pad - 8 * u);
    const under = plan.popup ? coin + 24 * u : 0;
    const text = (narrow: boolean) => words(NAVY, RANI, RANI, "#fff", narrow);
    if (plan.shape !== "story") {
      // The saree stands beside the words, under the logo.
      const top = pad + coin + 26 * u;
      const w = W * 0.44;
      const h = area - top;
      const x = W - pad * 0.8 - w;
      arch(ctx, img, x, area - h, w, h);
      stack(ctx, text(true), { x: pad, y: pad + under, w: x - pad - 26 * u, h: area - pad * 2 - under }, u);
    } else {
      // The words first, then the picture as large as the rest allows.
      const bottom = Math.max(stack(ctx, text(false), { x: pad, y: pad + under, w: W - pad * 2 - (plan.popup ? 0 : coin + 24 * u), h: area * (plan.popup ? 0.3 : 0.4) }, u), pad + coin - 60 * u);
      const h = area - bottom - 30 * u;
      const w = W * 0.66;
      arch(ctx, img, (W - w) / 2, area - h, w, h);
    }
  } else {
    // The pictures are 2:3. Wide shapes crop them; on tall ones the empty top is mirrored upwards.
    const tall = W * (img.naturalHeight / img.naturalWidth);
    const hidden = { marigold: 0.1, zari: 0.025, stall: 0 }[look as "marigold" | "zari" | "stall"] * tall;
    const top = look === "stall" ? Math.max(0, area - tall) : area - tall + hidden;
    ctx.drawImage(img, 0, top, W, tall);
    if (top > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, top + 1);
      ctx.clip();
      ctx.translate(0, top * 2);
      ctx.scale(1, -1);
      ctx.drawImage(img, 0, top, W, tall);
      ctx.restore();
    }
    const y = pad + coin + 30 * u;
    let region: Region;
    if (look === "stall") {
      const dark = top + tall * 0.5;
      const shade = ctx.createLinearGradient(0, 0, 0, dark);
      shade.addColorStop(0, "rgb(8 20 37 / .86)");
      shade.addColorStop(0.72, "rgb(8 20 37 / .72)");
      shade.addColorStop(1, "rgb(8 20 37 / 0)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, dark);
      region = { x: W * 0.07, y, w: W * 0.86, h: top + tall * 0.4 - y, align: "center", middle: true };
    } else if (look === "zari" && plan.shape === "square") region = { x: W * 0.19, y: pad, w: W * 0.81 - pad - coin - 24 * u, h: top + tall * 0.74 - pad };
    else if (look === "zari") region = { x: W * 0.19, y, w: W * 0.74, h: top + tall * 0.71 - y, middle: true };
    else region = { x: W * 0.12, y, w: W * 0.76, h: top + tall * 0.68 - y, align: "center", middle: true };
    medal(region.align === "center" ? (W - coin) / 2 : plan.popup ? region.x : W - pad - coin, pad - 8 * u);
    stack(ctx, look === "zari" ? words("#fff", "#fff", "#fff", RANI) : words("#fff", PALE, GOLD, NAVY), region, u);
  }

  // The strip: when and where, how to reach the shop, and the code.
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, area, W, strip);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, area, W, 6 * u);
  let right = W - pad;
  if (plan.qr) {
    const tile = Math.min(214 * u, strip - 40 * u);
    const [x, y] = [W - pad * 0.75 - tile, area + 6 * u + (strip - 6 * u - tile) / 2];
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(x, y, tile, tile, 14 * u);
    ctx.fill();
    ctx.font = bold(26 * u);
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.fillText(plan.qr.label, x + tile / 2, y + tile - 14 * u, tile - 20 * u);
    const code = tile - 58 * u;
    drawQr(ctx, plan.qr.url, x + (tile - code) / 2, y + 14 * u, code);
    right = x - 30 * u;
  }
  const home = site.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const reach = [`WhatsApp ${site.phoneDisplay.replace("+91 ", "")}`, `@${site.instagram.handle}`];
  const strong = (text: string, size: number, colour: string, before = 0, lines = 1): Block => ({ text, font: bold, size, leading: 1.08, colour, before, lines });
  const soft = (text: string, size: number, colour: string, before: number, lines = 1): Block => ({ text, font: plain, size, leading: 1.16, colour, before, lines, least: 0.85 });
  const where = [timing, place].filter(Boolean).join(", ");
  const says: (Block | "")[] = event
    ? [strong(dates || where, dates ? 52 : 40, "#fff", 0, dates ? 2 : 3), dates && where && soft(where, 34, "#fff", 18, 3), soft(`${home}, ${reach[0]}`, 28, GOLD, 22, 2)]
    : [strong(home, 58, "#fff"), soft(reach[0], 34, GOLD, 24), soft(reach[1], 34, GOLD, 16)];
  stack(ctx, says.filter((b): b is Block => Boolean(b)), { x: pad, y: area + 28 * u, w: right - pad, h: strip - 50 * u, middle: true }, u);
}

/** A photo in an arch, as in the shop. */
function arch(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h + 1, [w / 2, w / 2, 0, 0]);
  ctx.clip();
  cover(ctx, img, x, y, w, h + 1);
  ctx.restore();
}

export const posterFile = (canvas: HTMLCanvasElement, name: string) =>
  new Promise<File>((done, fail) => canvas.toBlob((b) => (b ? done(new File([b], name, { type: "image/jpeg" })) : fail(new Error("This browser couldn't save the poster. Try Chrome or Safari."))), "image/jpeg", 0.94));
