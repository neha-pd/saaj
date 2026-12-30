/**
 * Closing the whole shop for a while. Visitors get a friendly page instead of the shop, the team still sees everything,
 * and customers can still open their order page. With a time, the shop opens by itself.
 */
import { z } from "zod";
import { currentStaff } from "./auth";
import { parse, type Actor } from "./shop";
import { ShopError, escapeHtml, now } from "./util";

export type Closed = { message: string; /** UTC. Empty = until someone opens it. */ opensAt: string; since: string; by: string };
type Kept = Closed & { on: boolean };

export const DEFAULT_MESSAGE = "We're making some changes to the shop. Please come back soon.";
/** So that a busy page doesn't ask the database each time. Other servers follow within this time. */
const REMEMBER = 10_000;
let memory: { at: number; kept: Kept | null } | null = null;

async function read(env: Env) {
  if (!memory || Date.now() - memory.at > REMEMBER) {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'closed'").first<{ value: string }>();
    memory = { at: Date.now(), kept: row ? (JSON.parse(row.value) as Kept) : null };
  }
  return memory.kept;
}

/** Null while the shop is open. */
export async function closedNow(env: Env): Promise<Closed | null> {
  const kept = await read(env);
  if (!kept?.on || (kept.opensAt && kept.opensAt <= now())) return null;
  const { on: _on, ...closed } = kept;
  return closed;
}

export async function setClosed(env: Env, input: unknown, me: Actor) {
  if (me.role !== "owner") throw new ShopError(403, "Only the owner can close or open the shop.");
  const d = parse(
    z.object({
      closed: z.boolean(), message: z.string().trim().max(300).optional(),
      /** In India: 2026-12-31T18:00. Or a full UTC time. Empty = until someone opens it. */
      opensAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|\+05:30)?$/, "Give the time as 2026-12-31T18:00.")]).optional(),
    }),
    input,
  );
  memory = null;
  const before = await closedNow(env);
  const typed = d.opensAt === undefined ? (before?.opensAt ?? "") : d.opensAt;
  const time = typed ? new Date(/(Z|\+05:30)$/.test(typed) ? typed : `${typed}+05:30`) : null;
  if (time && Number.isNaN(time.getTime())) throw new ShopError(400, "That date doesn't exist.");
  const opensAt = time?.toISOString() ?? "";
  if (d.closed && opensAt && opensAt <= now()) throw new ShopError(400, "That time has already passed. Choose a later one.");
  const kept: Kept = { on: d.closed, message: d.message ?? before?.message ?? "", opensAt: d.closed ? opensAt : "", since: before?.since ?? now(), by: me.label };
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('closed', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(JSON.stringify(kept)).run();
  memory = null;
  return closedNow(env);
}

/** Staff pages, customers' own orders, and files keep working. */
const OPEN = /^\/(dashboard|admin|authorize|upload|poster|photos|order|unsubscribe|oauth|\.well-known)(\/|$)|^\/(robots\.txt|sitemap\.xml)$/;

const clock = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** The page visitors get while the shop is closed, or null when they may go on. */
export async function closedPage(request: Request, env: Env, url: URL) {
  if (OPEN.test(url.pathname)) return null;
  const closed = await closedNow(env);
  if (!closed || (await currentStaff(env, request))) return null;
  // 503 and Retry-After tell Google that this is a break, not the end.
  const wait = closed.opensAt ? Math.max(60, Math.ceil((Date.parse(closed.opensAt) - Date.now()) / 1000)) : 3600;
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": String(wait), "x-content-type-options": "nosniff", "x-frame-options": "DENY" };
  const page = await env.ASSETS.fetch(new URL("/closed/", url));
  const message = closed.message || DEFAULT_MESSAGE;
  if (page.status !== 200) return new Response(`<!doctype html><meta charset="utf-8"><title>SAAJ is closed for a while</title><p>${escapeHtml(message)}</p>`, { status: 503, headers });
  const html = new HTMLRewriter()
    // Only the picture and the words are needed. Without scripts the page can't try to turn into the shop.
    .on('script, link[rel="preload"][as="script"], link[rel="preload"][as="fetch"], link[rel="canonical"]', { element: (e) => void e.remove() })
    .on("[data-closed=message]", { element: (e) => void e.setInnerContent(message) })
    .on("[data-closed=when]", { element: (e) => (closed.opensAt ? void e.setInnerContent(`We open again on ${clock.format(new Date(closed.opensAt))}.`) : void e.remove()) })
    .transform(page);
  return new Response(html.body, { status: 503, headers });
}
