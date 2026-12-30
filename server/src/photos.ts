/**
 * Saree photos, kept in Workers KV (free, no card needed). Each photo is stored
 * twice: full size and a small one for cards. To move to R2 later, change only this file.
 */
import { findColours, measured } from "./colour-finder";
import { addPhoto, fillColours, getSaree } from "./shop";
import { ShopError, randomId } from "./util";

const MAX_BYTES = 3_000_000;

/** Trust the file's own first bytes, not the name or type the browser claims. */
function imageType(bytes: Uint8Array) {
  const at = (i: number, ...want: number[]) => want.every((b, n) => bytes[i + n] === b);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

async function readImage(value: File | string | null) {
  if (!(value instanceof File)) throw new ShopError(400, "No photo was sent.");
  if (value.size > MAX_BYTES) throw new ShopError(413, "That photo is too large.");
  const bytes = await value.arrayBuffer();
  const type = imageType(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
  if (!type) throw new ShopError(400, "Use a JPG, PNG or WebP photo.");
  return { bytes, type };
}

type Copy = { bytes: ArrayBuffer; type: string };

/** `look` is a tiny one for chat to look at. Only photos sent in through chat have it. */
export async function storeCopies(env: Env, { full, small, look }: { full: Copy; small: Copy; look?: Copy | null }) {
  const id = randomId(12);
  const put = (key: string, c: Copy) => env.PHOTOS.put(key, c.bytes, { metadata: { type: c.type } });
  await Promise.all([put(id, full), put(`${id}-small`, small), look && put(`${id}-look`, look)]);
  return `/photos/${id}`;
}

/** Stores one photo and returns how the site refers to it. */
export async function storePhoto(env: Env, form: FormData) {
  const [full, small, look] = await Promise.all([readImage(form.get("full")), readImage(form.get("small")), form.has("look") ? readImage(form.get("look")) : null]);
  const size = (name: string) => {
    const n = Number(form.get(name));
    if (!Number.isInteger(n) || n < 1 || n > 10_000) throw new ShopError(400, "The photo's size is missing.");
    return n;
  };
  const [width, height] = [size("width"), size("height")];
  return { src: await storeCopies(env, { full, small, look }), alt: String(form.get("alt") ?? "").trim().slice(0, 200), width, height };
}

/** Adds a photo to a saree. The first one also gives the saree its colours, unless staff already chose them. */
export async function savePhoto(env: Env, slug: string, form: FormData) {
  const saree = await addPhoto(env, slug, await storePhoto(env, form));
  if (saree.colours.length) return saree;
  return fillColours(env, slug, await findColours(env, await readImage(form.get("small")), measured(form.get("colours"))));
}

/** "Find them from the photo" in the dashboard: looks at the main photo again. */
export async function coloursFromPhoto(env: Env, ref: string, input: unknown) {
  const { photos } = await getSaree(env, ref);
  if (!photos[0]) throw new ShopError(400, "Add a photo first.");
  const { src } = photos[0];
  const stored = src.startsWith("/photos/")
    ? await env.PHOTOS.get(`${src.slice("/photos/".length)}-small`, "arrayBuffer")
    : await env.ASSETS.fetch(new Request(new URL(src, env.PUBLIC_URL))).then((r) => (r.ok ? r.arrayBuffer() : null));
  const type = stored && imageType(new Uint8Array(stored, 0, Math.min(16, stored.byteLength)));
  if (!stored || !type) throw new ShopError(404, "That photo couldn't be opened.");
  const colours = await findColours(env, { bytes: stored, type }, measured(JSON.stringify((input as { colours?: unknown } | null)?.colours ?? [])));
  if (!colours.length) throw new ShopError(502, "The colours couldn't be read from this photo. Please choose them yourself.", "failed");
  return { colours };
}

export async function servePhoto(request: Request, env: Env, url: URL) {
  const id = url.pathname.slice("/photos/".length);
  if (!/^[\w-]{16}$/.test(id)) return new Response("Not found", { status: 404 });
  const wanted = Number(url.searchParams.get("w")) || 0;
  const key = wanted > 0 && wanted <= 828 ? `${id}-small` : id;
  const { value, metadata } = await env.PHOTOS.getWithMetadata<{ type: string }>(key, { type: "stream", cacheTtl: 86_400 });
  if (!value) return new Response("Not found", { status: 404 });
  if (metadata?.type === "video/mp4") return serveVideo(request, await new Response(value).arrayBuffer());
  return new Response(value, {
    headers: { "content-type": metadata?.type ?? "image/webp", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}

/** iPhones only play a video that can be sent in pieces, so answer their Range requests. */
function serveVideo(request: Request, file: ArrayBuffer) {
  const headers = new Headers({ "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" });
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range || (!range[1] && !range[2])) return new Response(file, { headers });
  const last = file.byteLength - 1;
  const start = range[1] ? Number(range[1]) : Math.max(0, file.byteLength - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), last) : last;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${file.byteLength}` } });
  headers.set("content-range", `bytes ${start}-${end}/${file.byteLength}`);
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
