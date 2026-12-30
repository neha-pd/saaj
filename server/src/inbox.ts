/**
 * Instagram messages for the team, in the dashboard and in chat.
 *
 * They are read from Instagram each time and never stored here. Meta's rules: only the customer can start a
 * conversation, and the shop can answer for 24 hours after the customer's last message. After that, the team
 * answers in the Instagram app.
 */
import { z } from "zod";
import { InstagramError, ask, at, onFacebook, setting } from "./instagram";
import { parse } from "./shop";
import { ShopError } from "./util";

const WINDOW = 24 * 3600_000;

type Who = { id?: string; username?: string };
type Raw = {
  id: string; message?: string; from?: Who; created_time?: string; is_unsupported?: boolean;
  attachments?: { data?: { mime_type?: string; file_url?: string; image_data?: { url?: string }; video_data?: { url?: string } }[] };
  shares?: { data?: { link?: string }[] };
  story?: { reply_to?: { link?: string }; mention?: { link?: string } };
};
type Chat = { id: string; updated_time?: string; participants?: { data?: Who[] }; messages?: { data?: Raw[] } };

const MESSAGE = "id,message,from,created_time,attachments,shares,story,is_unsupported";
const HOW_TO_ALLOW = "In the Instagram app, open Settings, then Messages and story replies, Message controls, Connected tools, and turn on Allow access to messages. Then try again.";

async function connection(env: Env) {
  const [token, account, username] = await Promise.all([setting(env, "ig_token"), setting(env, "ig_account"), setting(env, "ig_username")]);
  if (!token) throw new ShopError(409, "Instagram isn't connected yet. The owner can connect it on this page, under Reels.", "not_connected");
  const url = (path: string, params: Record<string, string> = {}) => (account ? onFacebook : at)(env, path, { ...params, access_token: token });
  return { me: account || "me", username, url, mine: (w?: Who) => Boolean(w && ((account && w.id === account) || w.username === username)) };
}

/** Meta's own words help here, so they are passed on. */
function explain(e: unknown, what: string): never {
  if (e instanceof ShopError) throw e;
  console.error(JSON.stringify({ at: `instagram ${what}`, error: String(e) }));
  if (e instanceof InstagramError && e.expired) throw new ShopError(409, "The Instagram connection has ended. Connect it again under Reels.", "ended");
  const said = e instanceof InstagramError ? e.message.replace(/^\(#\d+\) ?/, "").slice(0, 200) : "";
  if (what === "reply") throw new ShopError(409, `Instagram didn't send the reply${said ? `: ${said}` : ". Try again in a minute."}`, "not_sent");
  throw new ShopError(502, `Instagram didn't open the messages${said ? ` (${said})` : ""}. ${HOW_TO_ALLOW}`, "no_messages");
}

const https = (url?: string) => (url?.startsWith("https://") ? url : "");

function message(m: Raw, mine: (w?: Who) => boolean) {
  const files = (m.attachments?.data ?? []).map((a) => ({ kind: a.image_data?.url ? "image" : a.video_data?.url ? "video" : "file", url: https(a.image_data?.url ?? a.video_data?.url ?? a.file_url) })).filter((f) => f.url);
  const link = https(m.shares?.data?.[0]?.link ?? m.story?.reply_to?.link ?? m.story?.mention?.link);
  return {
    id: m.id, mine: mine(m.from), at: m.created_time ? new Date(m.created_time).toISOString() : "", text: m.message ?? "", files,
    ...(link && { link, about: m.story ? "story" : "post" }),
    // Shared reels, reactions and stickers often arrive without anything to show.
    ...(!m.message && !files.length && !link && { unsupported: true }),
  };
}
type Message = ReturnType<typeof message>;

const short = (m?: Message) => (!m ? "" : m.text || (m.files[0] ? `Sent ${m.files[0].kind === "image" ? "a photo" : `a ${m.files[0].kind}`}` : m.link ? `Shared a ${m.about}` : "A reel, reaction or sticker"));
const recent = (iso: string) => Boolean(iso) && Date.now() - Date.parse(iso) < WINDOW;

/** Instagram takes a while for long lists, so the newest few come first. */
export async function listChats(env: Env, more = false) {
  const c = await connection(env);
  try {
    const { data } = await ask<{ data?: Chat[] }>(c.url(`/${c.me}/conversations`, { platform: "instagram", limit: more ? "40" : "12", fields: "id,updated_time,participants,messages.limit(1){id,message,from,created_time,attachments}" }));
    const chats = (data ?? []).map((t) => {
      const last = t.messages?.data?.[0] && message(t.messages.data[0], c.mine);
      return { id: t.id, name: t.participants?.data?.find((p) => !c.mine(p))?.username ?? "Instagram user", at: last?.at || (t.updated_time ? new Date(t.updated_time).toISOString() : ""), last: short(last).slice(0, 160), waiting: Boolean(last && !last.mine && recent(last.at)) };
    });
    return { chats, waiting: chats.filter((x) => x.waiting).length, older: (data?.length ?? 0) === 12 && !more };
  } catch (e) {
    return explain(e, "messages");
  }
}

const chatId = z.string().max(300).regex(/^[\w=.:+-]+$/, "That conversation isn't here.");

export async function readChat(env: Env, id: string) {
  const c = await connection(env);
  try {
    const t = await ask<Chat>(c.url(`/${encodeURIComponent(parse(chatId, id))}`, { fields: `id,participants,messages.limit(20){${MESSAGE}}` }));
    const them = t.participants?.data?.find((p) => !c.mine(p));
    const messages = (t.messages?.data ?? []).map((m) => message(m, c.mine)).reverse();
    const heard = messages.findLast((m) => !m.mine)?.at ?? "";
    return { id: t.id, name: them?.username ?? "Instagram user", messages, open: recent(heard), until: heard && new Date(Date.parse(heard) + WINDOW).toISOString(), person: them?.id ?? "" };
  } catch (e) {
    return explain(e, "messages");
  }
}

export async function replyTo(env: Env, id: string, input: unknown) {
  const { text } = parse(z.object({ text: z.string().trim().min(1, "Write a message first.").max(900, "Instagram allows about 900 letters in one message. Send it in two.") }), input);
  const chat = await readChat(env, id);
  if (!chat.open || !chat.person) throw new ShopError(409, "More than 24 hours have passed since their last message, so Instagram only lets you answer in its own app.", "too_late");
  const c = await connection(env);
  await ask(c.url(`/${c.me}/messages`), { recipient: { id: chat.person }, message: { text } }).catch((e) => explain(e, "reply"));
  return readChat(env, id);
}
