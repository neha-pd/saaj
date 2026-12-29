/** The parts of the website the team changes themselves: first screen, pictures, exhibitions and popups. */
import { z } from "zod";
import { COLLECTIONS, parse } from "./shop";
import { ShopError, now, randomId } from "./util";

const line = (max: number) => z.string().trim().max(max);
const picture = z.union([z.literal(""), z.string().regex(/^\/(photos|site|ig)\/[\w./-]+$/, "Choose a photo again.")]);
/** A page on our own site ("/shop") or a full https link. Never javascript: or http:. */
const link = z.union([z.literal(""), z.string().trim().max(500).regex(/^(\/(?!\/)|https:\/\/)\S*$/, "Use a link that starts with https:// or a page such as /shop.")]);

/** Every hero field may be empty, which means "use the built-in one". */
const hero = z.object({
  title: line(60), accent: line(60), text: line(160), button: line(30), buttonLink: link,
  photoPhone: picture, photoComputer: picture,
  /** Colour of the words, to suit the photo behind them. */
  words: z.enum(["light", "dark"]),
});
export type Hero = z.infer<typeof hero>;
const MAX_SLIDES = 6;
const EMPTY_HERO: Hero = { title: "", accent: "", text: "", button: "", buttonLink: "", photoPhone: "", photoComputer: "", words: "light" };

const SLOTS = [...COLLECTIONS, "ordering"] as const;
const pictures = z.partialRecord(z.enum(SLOTS), picture);

async function stored(env: Env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<{ value: string }>();
  const site = row ? (JSON.parse(row.value) as { slides?: Partial<Hero>[]; pictures?: Record<string, string> }) : {};
  return { slides: (site.slides?.length ? site.slides : [{}]).map((h) => ({ ...EMPTY_HERO, ...h })), pictures: site.pictures ?? {} };
}

export async function saveSite(env: Env, input: unknown) {
  const change = parse(z.object({ slides: z.array(hero.partial()).min(1, "Keep at least one slide.").max(MAX_SLIDES, `At most ${MAX_SLIDES} slides.`).optional(), pictures: pictures.optional() }), input);
  const site = await stored(env);
  const next = { slides: (change.slides ?? site.slides).map((h) => ({ ...EMPTY_HERO, ...h })), pictures: Object.fromEntries(Object.entries({ ...site.pictures, ...change.pictures }).filter(([, src]) => src)) };
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('site', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(JSON.stringify(next)).run();
  return next;
}

/* ------------------------------------------------------ exhibitions and popups */

const day = z.union([z.literal(""), z.iso.date("Choose a date.")]);
const notice = z
  .object({
    title: line(80).min(1, "Give it a title."), message: line(400), place: line(160), timing: line(80), startsOn: day, endsOn: day, photo: picture,
    buttonLabel: line(30), buttonLink: link, inPopup: z.boolean(), inBar: z.boolean(), inHome: z.boolean(), active: z.boolean(), isPoster: z.boolean(),
  })
  .partial();
type Notice = Required<z.infer<typeof notice>> & { id: string };

const COLUMN = {
  title: "title", message: "message", place: "place", timing: "timing", startsOn: "starts_on", endsOn: "ends_on", photo: "photo", buttonLabel: "button_label",
  buttonLink: "button_link", inPopup: "in_popup", inBar: "in_bar", inHome: "in_home", active: "active", isPoster: "is_poster",
} as const;

const toNotice = (r: Record<string, string | number>): Notice =>
  ({ id: r.id, ...Object.fromEntries(Object.entries(COLUMN).map(([k, c]) => [k, /^(in_|is_|active)/.test(c) ? r[c] === 1 : r[c]])) }) as Notice;

/** Today's date in India. */
export const indiaToday = (date = new Date()) => new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 10);

export async function listNotices(env: Env) {
  const { results } = await env.DB.prepare("SELECT * FROM notices ORDER BY active DESC, updated_at DESC").all<Record<string, string | number>>();
  const today = indiaToday();
  return results.map(toNotice).map((n) => ({ ...n, over: n.endsOn !== "" && n.endsOn < today }));
}

export async function saveNotice(env: Env, input: unknown, id?: string) {
  const data = parse(notice, input);
  if (!id && !data.title) throw new ShopError(400, "Give it a title.");
  const before = id ? (await listNotices(env)).find((n) => n.id === id) : undefined;
  if (id && !before) throw new ShopError(404, "That one isn't here any more.", "not_found");
  const whole = { ...before, ...data };
  if (whole.startsOn && whole.endsOn && whole.endsOn < whole.startsOn) throw new ShopError(400, "The last day is before the first day.");
  if (whole.buttonLabel && !whole.buttonLink) throw new ShopError(400, "Add the link the button should open.");
  const keys = (Object.keys(data) as (keyof typeof COLUMN)[]).filter((k) => data[k] !== undefined);
  const values = keys.map((k) => (typeof data[k] === "boolean" ? Number(data[k]) : (data[k] as string)));
  if (id) await env.DB.prepare(`UPDATE notices SET ${[...keys.map((k) => `${COLUMN[k]} = ?`), "updated_at = ?"].join(", ")} WHERE id = ?`).bind(...values, now(), id).run();
  else await env.DB.prepare(`INSERT INTO notices (id, updated_at, ${keys.map((k) => COLUMN[k]).join(", ")}) VALUES (?, ?, ${keys.map(() => "?").join(", ")})`).bind(randomId(8), now(), ...values).run();
  return listNotices(env);
}

export async function deleteNotice(env: Env, id: string) {
  await env.DB.prepare("DELETE FROM notices WHERE id = ?").bind(id).run();
  return listNotices(env);
}

/** What visitors get: only what is switched on and not over. */
export async function publicSite(env: Env) {
  const [site, notices] = await Promise.all([stored(env), listNotices(env)]);
  return { ...site, notices: notices.filter((n) => n.active && !n.over && (n.inPopup || n.inBar || n.inHome)).map(({ active: _a, over: _o, ...n }) => n) };
}
export const adminSite = async (env: Env) => ({ ...(await stored(env)), notices: await listNotices(env) });
