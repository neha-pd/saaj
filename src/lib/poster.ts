/**
 * Draws SAAJ's posters in the browser: a picture, the words, and a strip with the logo and a QR code.
 * Nothing is sent anywhere. Words shrink until they fit, so long titles never run off the poster.
 */
import qrcode from "qrcode-generator";
import { asset } from "./asset";
import { site } from "./site";

export type Look = "marigold" | "zari" | "stall" | "photo";
export type Shape = "post" | "story" | "square" | "print";
export type PosterWords = { title: string; line: string; highlight: string; dates: string; timing: string; place: string };
export type PosterPlan = { look: Look; shape: Shape; photo: string; words: PosterWords; /** The offer itself is the headline. */ big: boolean; qr: { url: string; label: string } | null };

export const LOOKS: { id: Look; name: string; src: string }[] = [
  { id: "marigold", name: "Marigold", src: "/site/poster-navy.webp" },
  { id: "zari", name: "Zari border", src: "/site/poster-rani.webp" },
  { id: "stall", name: "Our stall", src: "/site/poster-stall.webp" },
  { id: "photo", name: "Your photo", src: "" },
];
export const SHAPES: { id: Shape; name: string; w: number; h: number }[] = [
  { id: "post", name: "Instagram post", w: 1080, h: 1350 },
  { id: "story", name: "Story or Status", w: 1080, h: 1920 },
  { id: "square", name: "Square", w: 1080, h: 1080 },
  { id: "print", name: "A4 to print", w: 2480, h: 3508 },
];

const NAVY = "#1d2a4f", ROSE = "#a8265d", PINK = "#f7c9da", BLUSH = "#fdf0f5", PAPER = "#fffaf6", SOFT = "#4a5068";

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

/** Next.js gives the site's fonts made-up names, so ask the page what they are called. */
async function fonts() {
  const name = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const display = `${name("--font-fraunces")}, Georgia, serif`;
  const sans = `${name("--font-figtree")}, system-ui, sans-serif`;
  await Promise.all([`400 40px ${display}`, `italic 400 40px ${display}`, `500 40px ${sans}`, `600 40px ${sans}`].map((f) => document.fonts.load(f, "SAAJ 0123").catch(() => {})));
  return { display, sans };
}

type Block = { text: string; font: (size: number) => string; size: number; leading: number; colour: string; before: number; /** At most this many lines; `rather` is tried first, at larger sizes. */ lines: number; rather?: number; pill?: string };
type Region = { x: number; y: number; w: number; h: number; align: "left" | "center"; middle: boolean };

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

function stack(ctx: CanvasRenderingContext2D, blocks: Block[], r: Region, u: number) {
  const lay = (k: number) => {
    let height = 0;
    let fits = true;
    const items = blocks.map((b, i) => {
      const size = b.size * u * k;
      ctx.font = b.font(size);
      const room = b.pill ? r.w - size * 1.4 : r.w;
      const lines = balance(ctx, b.text, room);
      if (lines.length > (k > 0.72 ? (b.rather ?? b.lines) : b.lines) || lines.some((l) => ctx.measureText(l).width > room)) fits = false;
      const top = height + (i ? b.before * u * k : 0);
      height = top + (b.pill ? size * 1.75 : lines.length * size * b.leading);
      return { b, size, lines, top };
    });
    return { items, height, fits: fits && height <= r.h };
  };
  let k = 1.4;
  let plan = lay(k);
  while (!plan.fits && k > 0.3) plan = lay((k -= 0.03));

  let y0 = r.y + (r.middle ? (r.h - plan.height) / 2 : 0);
  if (y0 < r.y) y0 = r.y;
  ctx.textBaseline = "alphabetic";
  for (const { b, size, lines, top } of plan.items) {
    ctx.font = b.font(size);
    if (b.pill) {
      const w = ctx.measureText(b.text).width + size * 1.4;
      const x = r.align === "center" ? r.x + (r.w - w) / 2 : r.x;
      ctx.fillStyle = b.pill;
      ctx.beginPath();
      ctx.roundRect(x, y0 + top, w, size * 1.75, size);
      ctx.fill();
      ctx.fillStyle = b.colour;
      ctx.textAlign = "left";
      ctx.fillText(b.text, x + size * 0.7, y0 + top + size * 1.22);
      continue;
    }
    ctx.fillStyle = b.colour;
    ctx.textAlign = r.align;
    lines.forEach((l, n) => ctx.fillText(l, r.align === "center" ? r.x + r.w / 2 : r.x, y0 + top + size * (b.leading * n + 0.5 + b.leading / 2 - 0.16)));
  }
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
  const look = plan.look === "photo" && !plan.photo ? "marigold" : plan.look;
  const [img, coin, { display, sans }] = await Promise.all([picture(look === "photo" ? plan.photo : LOOKS.find((l) => l.id === look)!.src), picture("/brand/saaj-logo.jpg"), fonts()]);
  if (!live()) return;
  const u = W / 1080;
  const strip = (plan.shape === "square" ? 150 : 172) * u;
  const area = H - strip;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";

  let region: Region;
  if (look === "photo") {
    ctx.fillStyle = BLUSH;
    ctx.fillRect(0, 0, W, area);
    if (plan.shape === "story") {
      const tall = area * 0.6;
      cover(ctx, img, 0, 0, W, tall);
      region = { x: 72 * u, y: tall + 40 * u, w: W - 144 * u, h: area - tall - 80 * u, align: "left", middle: true };
    } else {
      const wide = W * 0.52;
      cover(ctx, img, W - wide, 0, wide, area);
      region = { x: 60 * u, y: 60 * u, w: W - wide - 104 * u, h: area - 120 * u, align: "left", middle: true };
    }
  } else {
    // The pictures are 2:3. Wide shapes crop them; on tall ones the empty top is mirrored upwards.
    const tall = W * (img.naturalHeight / img.naturalWidth);
    const hidden = { marigold: 0.1, zari: 0.025, stall: 0 }[look] * tall;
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
    if (look === "stall") {
      const dark = top + tall * 0.44;
      const shade = ctx.createLinearGradient(0, 0, 0, dark);
      shade.addColorStop(0, "rgb(16 20 38 / .82)");
      shade.addColorStop(0.7, "rgb(16 20 38 / .72)");
      shade.addColorStop(1, "rgb(16 20 38 / 0)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, dark);
      region = { x: W * 0.07, y: 54 * u, w: W * 0.86, h: top + tall * 0.34 - 54 * u, align: "center", middle: true };
    } else if (look === "zari") {
      region = { x: W * 0.19, y: 64 * u, w: W * 0.74, h: top + tall * 0.735 - 64 * u, align: "left", middle: true };
    } else {
      region = { x: W * 0.125, y: 48 * u, w: W * 0.75, h: top + tall * 0.69 - 48 * u, align: "center", middle: true };
    }
  }

  const light = look !== "photo";
  const { title, line, highlight, dates, timing, place } = plan.words;
  const serif = (size: number) => `400 ${size}px ${display}`;
  const italic = (size: number) => `italic 400 ${size}px ${display}`;
  const bold = (size: number) => `600 ${size}px ${sans}`;
  const plain = (size: number) => `500 ${size}px ${sans}`;
  const [ink, second] = light ? ["#fff", PINK] : [NAVY, ROSE];
  const blocks: (Block | false | "")[] = [
    highlight && plan.big && { text: highlight, font: serif, size: 176, leading: 1, colour: ink, before: 0, lines: 2 },
    highlight && !plan.big && { text: highlight, font: bold, size: 38, leading: 1, colour: look === "zari" ? ROSE : "#fff", before: 0, lines: 1, pill: look === "zari" ? "#fff" : ROSE },
    title && { text: title, font: serif, size: plan.big && highlight ? 74 : 118, leading: 1.04, colour: ink, before: 30, lines: look === "photo" && plan.shape !== "story" ? 5 : 3, rather: look === "photo" && plan.shape !== "story" ? 3 : 2 },
    line && { text: line, font: italic, size: 50, leading: 1.18, colour: second, before: 20, lines: 3 },
    dates && { text: dates, font: bold, size: 58, leading: 1.15, colour: ink, before: 46, lines: 2 },
    timing && { text: timing, font: plain, size: 38, leading: 1.25, colour: ink, before: dates ? 8 : 40, lines: 2 },
    place && { text: place, font: plain, size: 38, leading: 1.25, colour: ink, before: dates || timing ? 8 : 40, lines: 4 },
  ];
  stack(ctx, blocks.filter((b): b is Block => Boolean(b)), region, u);

  // The strip: who we are, and where the code leads.
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, area, W, strip);
  const mid = area + strip / 2;
  const c = 104 * u;
  ctx.save();
  ctx.beginPath();
  ctx.arc(48 * u + c / 2, mid, c / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(coin, 48 * u, mid - c / 2, c, c);
  ctx.restore();
  const left = 48 * u + c + 22 * u;
  ctx.textAlign = "left";
  ctx.fillStyle = NAVY;
  ctx.font = serif(46 * u);
  ctx.fillText("SAAJ", left, mid - 18 * u);
  ctx.font = plain(25 * u);
  ctx.fillStyle = SOFT;
  ctx.fillText(`@${site.instagram.handle}`, left, mid + 17 * u);
  ctx.fillText(`WhatsApp ${site.phoneDisplay.replace("+91 ", "")}`, left, mid + 51 * u);
  if (plan.qr) {
    const q = 122 * u;
    drawQr(ctx, plan.qr.url, W - 48 * u - q, mid - q / 2, q);
    ctx.textAlign = "right";
    ctx.fillStyle = NAVY;
    ctx.font = plain(27 * u);
    const words = wrap(ctx, plan.qr.label, 210 * u);
    words.forEach((l, i) => ctx.fillText(l, W - 72 * u - q, mid + (i - (words.length - 1) / 2) * 34 * u + 9 * u));
  }
}

export const posterFile = (canvas: HTMLCanvasElement, name: string) =>
  new Promise<File>((done, fail) => canvas.toBlob((b) => (b ? done(new File([b], name, { type: "image/jpeg" })) : fail(new Error("This browser couldn't save the poster. Try Chrome or Safari."))), "image/jpeg", 0.94));
