/**
 * Brings SAAJ's own Instagram reels to the website by themselves.
 *
 * The owner pastes an access key once (dashboard → Settings). Every hour we read the
 * account's latest posts and keep the videos. A reel shows on the site when its caption
 * has one of the chosen hashtags, for example #review or #exhibition. Reels without one are
 * sorted by the words in the caption (src/reel-words.ts), if they can play here. The owner can switch that off.
 *
 * Instagram leaves out the video file when a reel uses a song from its music library.
 * Such a reel shows its cover, unless staff upload the video themselves (played silently).
 *
 * Meta has two kinds of key. New apps get a "Unified login" key, used on graph.facebook.com with the
 * account's number. Keys from older apps ("Instagram login") use graph.instagram.com. Both work here.
 */
import { z } from "zod";
import { groupByWords, isPast } from "./reel-words";
import { parse, type Actor } from "./shop";
import { ShopError, now, randomId } from "./util";

const KEEP = 60; // newest reels to keep
const MAX_VIDEO = 24_000_000; // one KV value can hold 25 MB

type Media = { id: string; caption?: string; media_type?: string; media_url?: string; thumbnail_url?: string; permalink?: string; timestamp?: string };

export class InstagramError extends Error {
  constructor(
    message: string,
    public expired: boolean,
  ) {
    super(message);
  }
}

export const setting = async (env: Env, key: string) => (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string }>())?.value ?? "";
const save = (env: Env, key: string, value: string) => env.DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2").bind(key, value);

export async function ask<T>(url: string, send?: unknown): Promise<T> {
  const res = await fetch(url, { ...(send !== undefined && { method: "POST", body: JSON.stringify(send) }), headers: { accept: "application/json", ...(send !== undefined && { "content-type": "application/json" }) }, signal: AbortSignal.timeout(25_000) });
  const data = (await res.json().catch(() => null)) as (T & { error?: { message?: string; code?: number } }) | null;
  // 190 is Instagram's code for a key that has expired or been withdrawn.
  if (!res.ok || !data || data.error) throw new InstagramError(data?.error?.message ?? `Instagram answered ${res.status}`, data?.error?.code === 190);
  return data;
}

export const at = (env: Env, path: string, params: Record<string, string>) => `${env.INSTAGRAM_API}${path}?${new URLSearchParams(params)}`;
export const onFacebook = (env: Env, path: string, params: Record<string, string>) => `${env.FACEBOOK_API}${path}?${new URLSearchParams(params)}`;

/** "#Review 😊 #SAAJ" → ["review", "saaj"] */
export const hashtags = (caption: string) => [...new Set([...caption.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase()))];

const codeOf = (permalink = "") => /instagram\.com\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]+)/.exec(permalink)?.[1] ?? "";
const https = (url = "") => (url.startsWith("https://") ? url : "");

export async function connectInstagram(env: Env, input: unknown) {
  const { token } = parse(z.object({ token: z.string().trim().min(20, "Paste the whole access key.").max(1000) }), input);
  const older = async () => ({ account: "", username: (await ask<{ username?: string }>(at(env, "/me", { fields: "user_id,username", access_token: token }))).username });
  const unified = async () => {
    const { data } = await ask<{ data?: { id: string }[] }>(onFacebook(env, "/me/assigned_instagram_accounts", { access_token: token }));
    const account = data?.[0]?.id;
    if (!account || !/^\d+$/.test(account)) throw new ShopError(400, "The key works, but no Instagram account was shared with it. Press Generate token again and choose SAAJ's account.", "no_account");
    return { account, username: (await ask<{ username?: string }>(onFacebook(env, `/${account}`, { fields: "username", access_token: token }))).username };
  };
  // Older keys start with "IG".
  const [first, second] = token.startsWith("IG") ? [older, unified] : [unified, older];
  const me = await first().catch((e) => {
    if (e instanceof ShopError) throw e;
    return second().catch((e2) => {
      console.error(JSON.stringify({ at: "instagram connect", errors: [String(e), String(e2)] }));
      throw new ShopError(400, "Instagram didn't accept that key. Make a new one and paste it again.", "bad_token");
    });
  });
  await env.DB.batch([save(env, "ig_token", token), save(env, "ig_token_at", now()), save(env, "ig_account", me.account), save(env, "ig_username", me.username ?? ""), save(env, "ig_error", "")]);
  await syncReels(env);
  return instagramStatus(env);
}

export async function disconnectInstagram(env: Env) {
  await env.DB.batch([env.DB.prepare("DELETE FROM settings WHERE key IN ('ig_token','ig_token_at','ig_account','ig_username','ig_error','ig_synced_at')"), env.DB.prepare("DELETE FROM reels")]);
}

/** Runs every hour, and when staff press "Check now". */
export async function syncReels(env: Env) {
  const [saved, account] = await Promise.all([setting(env, "ig_token"), setting(env, "ig_account")]);
  let token = saved;
  if (!token) return;
  try {
    // An older key lasts 60 days. Renewing it every week keeps it alive for good. A unified key lasts as long as the owner chose in Meta.
    if (!account && Date.now() - Date.parse(await setting(env, "ig_token_at")) > 7 * 86_400_000) {
      const fresh = await ask<{ access_token: string }>(at(env, "/refresh_access_token", { grant_type: "ig_refresh_token", access_token: token }));
      token = fresh.access_token;
      await env.DB.batch([save(env, "ig_token", token), save(env, "ig_token_at", now())]);
    }

    const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";
    const found: Media[] = [];
    let page: { data: Media[]; paging?: { next?: string } } | null = await ask((account ? onFacebook : at)(env, `/${account || "me"}/media`, { fields, limit: "50", access_token: token }));
    for (let n = 0; page && n < 4; n++) {
      found.push(...page.data);
      const next: string | undefined = page.paging?.next;
      // Only follow links that stay on Meta's own address: they carry the key.
      page = next && new URL(next).origin === new URL(account ? env.FACEBOOK_API : env.INSTAGRAM_API).origin && found.filter((m) => m.media_type === "VIDEO").length < KEEP ? await ask(next) : null;
    }

    const stamp = now();
    const reels = found.filter((m) => m.media_type === "VIDEO" && codeOf(m.permalink)).slice(0, KEEP);
    const statements = reels.map((m) =>
      env.DB.prepare(
        `INSERT INTO reels (id, code, caption, tags, cover_url, video_url, posted_at, synced_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT (id) DO UPDATE SET code = ?2, caption = ?3, tags = ?4, cover_url = ?5, video_url = ?6, posted_at = ?7, synced_at = ?8`,
      ).bind(m.id, codeOf(m.permalink), m.caption ?? "", JSON.stringify(hashtags(m.caption ?? "")), https(m.thumbnail_url), https(m.media_url), new Date(m.timestamp ?? stamp).toISOString(), stamp),
    );
    // Anything not seen this time was deleted on Instagram (or is too old), so it leaves the site too.
    statements.push(env.DB.prepare("DELETE FROM reels WHERE synced_at <> ?").bind(stamp), save(env, "ig_synced_at", stamp), save(env, "ig_error", ""));
    await env.DB.batch(statements);
  } catch (e) {
    const expired = e instanceof InstagramError && e.expired;
    console.error(JSON.stringify({ at: "instagram sync", error: String(e) }));
    // The reels already on the site stay. The dashboard says what is wrong.
    await save(env, "ig_error", expired ? "The connection has ended. Connect Instagram again." : "Instagram didn't answer the last check. It will be tried again within the hour.").run();
  }
}

type Row = { id: string; code: string; caption: string; tags: string; cover_url: string; video_url: string; upload: string; hidden: number; posted_at: string; placed: string; saree: string };
type Group = { tag: string; label: string };

const reelTags = async (env: Env) => JSON.parse((await setting(env, "reel_tags")) || "[]") as Group[];
/** #review and #reviews count as the same tag. */
const same = (a: string, b: string) => a.replace(/s$/, "") === b.replace(/s$/, "");

/** First line of the caption without its hashtags, as a short title. */
function titleOf(caption: string, fallback: string) {
  const line = caption.split("\n").map((l) => l.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/\s+/g, " ").trim()).find((l) => /[\p{L}\p{N}]/u.test(l)) ?? "";
  if (line.length <= 70) return line || fallback;
  return `${line.slice(0, 68).replace(/\s+\S*$/, "")}…`;
}

const byWords = async (env: Env) => (await setting(env, "reel_words")) !== "0";

const view = (r: Row, groups: Group[], words: boolean) => {
  const tags = JSON.parse(r.tags) as string[];
  // First where staff put it, then its hashtags, then the words in the caption.
  const placed = groups.filter((g) => g.tag === r.placed);
  const chosen = placed.length ? placed : groups.filter((g) => tags.some((t) => same(t, g.tag)));
  const guess = !chosen.length && words && (r.upload || r.video_url) ? groupByWords(r.caption, r.posted_at) : null;
  const mine = guess ? groups.filter((g) => same(g.tag, guess)) : chosen;
  return {
    id: r.id,
    code: r.code,
    title: titleOf(r.caption, mine[0]?.label ?? "SAAJ on Instagram"),
    tags: mine.map((g) => g.tag),
    poster: `/api/reels/${r.id}/cover`,
    ...((r.upload || r.video_url) && { video: r.upload ? `/photos/${r.upload}` : `/api/reels/${r.id}/video` }),
    ...(r.upload && { silent: true }),
    postedAt: r.posted_at,
    ...(r.saree && { saree: r.saree }),
    hidden: r.hidden === 1,
    guessed: Boolean(guess) && mine.length > 0,
    placed: placed[0]?.tag ?? "",
    past: mine.length > 0 && isPast(mine[0].tag, r.caption, r.posted_at),
  };
};

/** For the website: newest first, with stalls and offers that are over at the end. Only reels that belong to one of the groups. */
export async function publicReels(env: Env) {
  const [groups, words, { results }] = await Promise.all([reelTags(env), byWords(env), env.DB.prepare("SELECT * FROM reels WHERE hidden = 0 ORDER BY posted_at DESC").all<Row>()]);
  const reels = results.map((r) => view(r, groups, words)).filter((r) => r.tags.length || r.saree).sort((a, b) => Number(a.past) - Number(b.past)).map(({ hidden: _hidden, id: _id, guessed: _guessed, placed: _placed, ...r }) => r);
  return { reels, groups: groups.filter((g) => reels.some((r) => r.tags.includes(g.tag))) };
}

/** Sends the browser to Instagram's current file. */
export async function reelFile(env: Env, id: string, kind: "cover" | "video") {
  const row = await env.DB.prepare("SELECT cover_url, video_url FROM reels WHERE id = ?").bind(id).first<{ cover_url: string; video_url: string }>();
  const url = kind === "cover" ? row?.cover_url : row?.video_url;
  if (!url) throw new ShopError(404, "Not found.", "not_found");
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "public, max-age=1800" } });
}

export async function instagramStatus(env: Env) {
  const [words, token, username, error, syncedAt, groups, { results }] = await Promise.all([
    byWords(env),
    setting(env, "ig_token"), setting(env, "ig_username"), setting(env, "ig_error"), setting(env, "ig_synced_at"), reelTags(env),
    env.DB.prepare("SELECT * FROM reels ORDER BY posted_at DESC").all<Row>(),
  ]);
  return { connected: Boolean(token), username, error, syncedAt, groups, byWords: words, reels: results.map((r) => ({ ...view(r, groups, words), plays: Boolean(r.upload || r.video_url), uploaded: Boolean(r.upload) })) };
}

export async function saveReelTags(env: Env, input: unknown) {
  const { groups, byWords: words } = parse(
    z.object({
      byWords: z.boolean().optional(),
      groups: z.array(z.object({
        tag: z.string().transform((t) => t.replace(/[#\s]/g, "").toLowerCase()).pipe(z.string().regex(/^[\p{L}\p{N}_]{1,40}$/u, "A hashtag can only have letters and numbers.")),
        label: z.string().trim().min(1, "Give every hashtag a name.").max(30),
      })).max(8),
    }),
    input,
  );
  await save(env, "reel_tags", JSON.stringify(groups.filter((g, i) => groups.findIndex((x) => same(x.tag, g.tag)) === i))).run();
  if (words !== undefined) await save(env, "reel_words", words ? "1" : "0").run();
  return instagramStatus(env);
}

export async function updateReel(env: Env, id: string, input: unknown) {
  const d = parse(z.object({ hidden: z.boolean().optional(), placed: z.string().max(41).optional(), saree: z.string().max(140).optional() }), input);
  if (d.placed && !(await reelTags(env)).some((g) => g.tag === d.placed)) throw new ShopError(400, "Choose one of the groups.");
  if (d.saree && !(await env.DB.prepare("SELECT 1 FROM sarees WHERE slug = ?").bind(d.saree).first())) throw new ShopError(400, "That saree isn't in the shop any more.");
  const done = await env.DB.prepare("UPDATE reels SET hidden = COALESCE(?1, hidden), placed = COALESCE(?2, placed), saree = COALESCE(?4, saree) WHERE id = ?3").bind(d.hidden === undefined ? null : Number(d.hidden), d.placed ?? null, id, d.saree ?? null).run();
  if (!done.meta.changes) throw new ShopError(404, "That reel isn't here any more.", "not_found");
  return instagramStatus(env);
}

/** Staff add the video of a reel Instagram keeps back. The site plays it without sound. */
export async function uploadReelVideo(env: Env, id: string, form: FormData, _actor: Actor) {
  const row = await env.DB.prepare("SELECT upload FROM reels WHERE id = ?").bind(id).first<{ upload: string }>();
  if (!row) throw new ShopError(404, "That reel isn't here any more.", "not_found");
  const file = form.get("video") as unknown as File | string | null;
  if (!(file instanceof File)) throw new ShopError(400, "No video was sent.");
  if (file.size > MAX_VIDEO) throw new ShopError(413, "That video is over 24 MB. Make it shorter or smaller.");
  const bytes = await file.arrayBuffer();
  // MP4 and MOV files both have "ftyp" from the fifth byte.
  if (new TextDecoder().decode(new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength))).slice(4, 8) !== "ftyp") throw new ShopError(400, "Use an MP4 or MOV video.");
  const key = randomId(12);
  await env.PHOTOS.put(key, bytes, { metadata: { type: "video/mp4" } });
  await env.DB.prepare("UPDATE reels SET upload = ? WHERE id = ?").bind(key, id).run();
  if (row.upload) await env.PHOTOS.delete(row.upload);
  return instagramStatus(env);
}
