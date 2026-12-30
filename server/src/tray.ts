/**
 * The photo tray: pictures on their way from someone's phone into the shop by chat.
 *
 * Chat apps show a photo to the AI but don't hand the file to a connected shop. So chat opens a box (or a link) where staff
 * add their photos. They wait here, chat looks at them, and then puts them on sarees, posters or the home page.
 */
import { z } from "zod";
import { base64, findColours, measured } from "./colour-finder";
import { storeCopies, storePhoto } from "./photos";
import { parse, type Actor, type Photo } from "./shop";
import { ShopError, now, randomId, sha256 } from "./util";

const HOURS = 24;
export const PER_LINK = 40;
const KEEP_DAYS = 14;

type Row = { id: string; link: string; staff_id: string; name: string; kind: "photo" | "poster"; width: number; height: number; colours: string; used_for: string; created_at: string };

/* -------------------------------------------------------------- box and link */

/** A link that is good for a day and can do one thing: add photos to this person's tray. `poster` asks the page behind it to draw one. */
export async function trayLink(env: Env, me: Actor, poster?: object) {
  const token = randomId(24);
  const link = await sha256(token);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM tray_links WHERE expires_at < ?").bind(now()),
    env.DB.prepare("INSERT INTO tray_links (token_hash, staff_id, poster, expires_at) VALUES (?, ?, ?, ?)").bind(link, me.id, poster ? JSON.stringify(poster) : "", new Date(Date.now() + HOURS * 3600_000).toISOString()),
  ]);
  return { link, token, page: `${env.PUBLIC_URL}/upload/?box=${token}`, send: `${env.PUBLIC_URL}/api/tray?t=${token}` };
}

async function linkFor(env: Env, token: string) {
  const row = await env.DB.prepare("SELECT token_hash AS link, staff_id, poster FROM tray_links WHERE token_hash = ? AND expires_at > ?").bind(await sha256(token), now()).first<{ link: string; staff_id: string; poster: string }>();
  if (!row) throw new ShopError(403, "This link has expired. Ask for a new one in the chat.", "expired");
  return row;
}

const inLink = async (env: Env, link: string) => (await env.DB.prepare("SELECT * FROM tray WHERE link = ? ORDER BY rowid").bind(link).all<Row>()).results;

/** What the box shows. */
export async function openTray(env: Env, token: string) {
  const { link, poster } = await linkFor(env, token);
  const photos = await inLink(env, link);
  return { photos: photos.map((p) => ({ id: p.id, src: `/photos/${p.id}`, name: p.name })), max: PER_LINK, poster: poster ? (JSON.parse(poster) as unknown) : null };
}

export async function addToTray(env: Env, token: string, form: FormData) {
  const { link, staff_id, poster } = await linkFor(env, token);
  if ((await inLink(env, link)).length >= PER_LINK) throw new ShopError(400, `One box takes ${PER_LINK} photos. Ask for another one in the chat.`);
  const photo = await storePhoto(env, form);
  await keepRow(env, { link, staffId: staff_id, photo, name: photo.alt, kind: poster ? "poster" : "photo", colours: JSON.stringify(measured(form.get("colours"))) });
  return openTray(env, token);
}

const keepRow = (env: Env, r: { link: string; staffId: string; photo: Photo; name: string; kind: Row["kind"]; colours: string }) =>
  env.DB.prepare("INSERT INTO tray (id, link, staff_id, name, kind, width, height, colours, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(r.photo.src.slice("/photos/".length), r.link, r.staffId, r.name.slice(0, 120), r.kind, r.photo.width, r.photo.height, r.colours, now()).run();

/* ------------------------------------------------------------- used from chat */

/** Newest twenty, in the order they were added. */
export async function listTray(env: Env, me: Actor, opts: { used?: boolean; link?: string } = {}) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM (SELECT rowid AS n, * FROM tray WHERE staff_id = ?1 AND (?2 = '' OR link = ?2) AND (?3 = 1 OR used_for = '') AND created_at > ?4 ORDER BY rowid DESC LIMIT 20) ORDER BY n`,
  ).bind(me.id, opts.link ?? "", Number(opts.used ?? false), new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString()).all<Row>();
  return results;
}

/** A small copy for chat to look at. Chat apps cut off long answers, so big ones are left out. */
export async function lookAt(env: Env, id: string) {
  const { value, metadata } = await env.PHOTOS.getWithMetadata<{ type: string }>(`${id}-look`, "arrayBuffer");
  if (!value || value.byteLength > 45_000) return null;
  return { type: "image" as const, data: base64(new Uint8Array(value)), mimeType: metadata?.type ?? "image/jpeg" };
}

/** The photos chat named, in that order. */
export async function fromTray(env: Env, ids: string[]) {
  const wanted = [...new Set(ids)];
  const { results } = await env.DB.prepare("SELECT * FROM tray WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(wanted)).all<Row>();
  return wanted.map((id) => {
    const row = results.find((r) => r.id === id);
    if (!row) throw new ShopError(404, `There is no uploaded photo "${id}". Look at uploaded_photos for the right ids.`, "not_found");
    return row;
  });
}
export const asPhoto = (r: Row, alt: string): Photo => ({ src: `/photos/${r.id}`, alt, width: r.width, height: r.height });

export const markUsed = (env: Env, ids: string[], what: string) =>
  env.DB.prepare("UPDATE tray SET used_for = ?1 WHERE id IN (SELECT value FROM json_each(?2))").bind(what.slice(0, 120), JSON.stringify(ids)).run();

/** The saree's colours, from its first photo. Staff's own words win over this. */
export async function coloursOf(env: Env, r: Row) {
  const { value, metadata } = await env.PHOTOS.getWithMetadata<{ type: string }>(`${r.id}-small`, "arrayBuffer");
  return value ? findColours(env, { bytes: value, type: metadata?.type ?? "image/webp" }, measured(r.colours)) : [];
}

/* ------------------------------------------------------- a picture from a link */

const MOST = 20_000_000;

/** Links people copy from Google Drive and Dropbox open a page. This is where the file itself is. */
function fileAddress(typed: string, local: boolean) {
  const url = URL.parse(typed.trim());
  if (!url || (url.protocol !== "https:" && !local)) throw new ShopError(400, "Use a link that starts with https://.");
  const drive = url.hostname === "drive.google.com" && (/\/file\/d\/([\w-]+)/.exec(url.pathname)?.[1] ?? url.searchParams.get("id"));
  if (drive) return `https://drive.google.com/uc?export=download&id=${drive}`;
  if (/(^|\.)dropbox\.com$/.test(url.hostname)) url.searchParams.set("raw", "1");
  return url.href;
}

async function download(address: string) {
  const res = await fetch(address, { signal: AbortSignal.timeout(20_000), headers: { accept: "image/*" } }).catch(() => null);
  if (!res?.ok || !res.body) throw new ShopError(502, "That link couldn't be opened. Check that anyone with the link can see it.");
  if (!/^(image\/|application\/octet-stream|binary\/)/i.test(res.headers.get("content-type") ?? "image/")) throw new ShopError(400, "That link opens a page, not a picture. Copy the address of the picture itself.");
  const parts: ArrayBuffer[] = [];
  let size = 0;
  for await (const part of res.body) {
    size += part.byteLength;
    if (size > MOST) throw new ShopError(413, "That picture is larger than 20 MB.");
    parts.push(new Uint8Array(part).buffer);
  }
  return new Blob(parts);
}

/** Brings in a picture from Canva, Drive or any other link, and makes the same sizes a phone upload has. */
export async function trayFromLink(env: Env, me: Actor, input: unknown) {
  const d = parse(z.object({ link: z.string().max(2000), name: z.string().trim().max(120).default("") }), input);
  const file = await download(fileAddress(d.link, env.PUBLIC_URL.startsWith("http://localhost")));
  const size = (longest: number, format: "image/webp" | "image/jpeg", quality: number) =>
    env.IMAGES.input(file.stream()).transform({ width: longest, height: longest, fit: "scale-down" }).output({ format, quality }).then((r) => r.response().arrayBuffer());
  let info: { width: number; height: number };
  let copies: ArrayBuffer[];
  try {
    const found = await env.IMAGES.info(file.stream());
    if (!("width" in found)) throw new Error("no size");
    info = found;
    copies = await Promise.all([size(1800, "image/webp", 84), size(720, "image/webp", 84), size(400, "image/jpeg", 65)]);
  } catch (e) {
    console.error(JSON.stringify({ at: "picture from a link", error: String(e).slice(0, 300) }));
    throw new ShopError(400, "That isn't a picture the shop can use. JPG, PNG, WebP and iPhone photos work.");
  }
  const by = Math.min(1, 1800 / Math.max(info.width, info.height));
  const src = await storeCopies(env, { full: { bytes: copies[0], type: "image/webp" }, small: { bytes: copies[1], type: "image/webp" }, look: { bytes: copies[2], type: "image/jpeg" } });
  const photo = { src, alt: d.name, width: Math.round(info.width * by), height: Math.round(info.height * by) };
  await keepRow(env, { link: "", staffId: me.id, photo, name: d.name || "From a link", kind: "photo", colours: "[]" });
  return src.slice("/photos/".length);
}

/** Every hour: photos nobody used for two weeks go, so the free storage lasts. */
export async function clearTray(env: Env) {
  const { results } = await env.DB.prepare("SELECT id FROM tray WHERE used_for = '' AND created_at < ? LIMIT 20").bind(new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString()).all<{ id: string }>();
  await Promise.all(results.flatMap(({ id }) => [id, `${id}-small`, `${id}-look`].map((k) => env.PHOTOS.delete(k))));
  if (results.length) await env.DB.prepare("DELETE FROM tray WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(results.map((r) => r.id))).run();
}
