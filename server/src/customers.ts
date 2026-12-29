/**
 * Customer accounts, and what the team knows about each customer.
 *
 * Signing in is a mobile number and a PIN, or Google. A mobile number typed on a form is not
 * proof, so an account only shows orders placed while signed in or added with their private link.
 */
import { z } from "zod";
import { mailSetup, resend } from "./alerts";
import { customerOrder, getOrder, parse } from "./shop";
import { ShopError, escapeHtml, now, randomId, sha256 } from "./util";

const COOKIE = "__Host-saaj_me";
const DAYS = 180;
export const GROUPS = ["everyone", "new", "first", "second", "regular"] as const;
export type Group = (typeof GROUPS)[number];

type Row = {
  id: string; phone: string | null; name: string; email: string; google_id: string | null; pin_hash: string; pin_tries: number; pin_locked: string;
  wants_offers: number; offers_at: string; note: string; created_at: string; last_seen: string;
};

/** Orders that count towards being a regular: everything except cancelled ones. */
const COUNTED = "(SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status <> 'cancelled')";
export const groupOf = (orders: number): Exclude<Group, "everyone"> => (orders === 0 ? "new" : orders === 1 ? "first" : orders === 2 ? "second" : "regular");

const phoneField = z.string().transform((v, ctx) => {
  const digits = v.replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "");
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." });
  return z.NEVER;
});
const pinField = z.string().trim().regex(/^\d{6}$/, "Choose a 6-digit PIN.").refine((p) => !/^(\d)\1{5}$/.test(p) && !"01234567890123456789".includes(p) && !"98765432109876543210".includes(p), "Choose a PIN that's harder to guess.");

/** A PIN is short, so it is mixed with a server-only secret: a copy of the database alone can't reveal it. */
async function hashPin(env: Env, id: string, pin: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(env.APP_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${id}:${pin}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ------------------------------------------------------------------ sessions */

const tokenOf = (request: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
export const endCustomerCookie = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export async function customerSession(env: Env, id: string) {
  const token = randomId(32);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM customer_sessions WHERE expires_at < ?").bind(now()),
    env.DB.prepare("INSERT INTO customer_sessions (token_hash, customer_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), id, new Date(Date.now() + DAYS * 86_400_000).toISOString()),
    env.DB.prepare("UPDATE customers SET last_seen = ?, pin_tries = 0, pin_locked = '' WHERE id = ?").bind(now(), id),
  ]);
  return `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86_400}; HttpOnly; Secure; SameSite=Lax`;
}

export async function currentCustomer(env: Env, request: Request) {
  const token = tokenOf(request);
  if (!token) return null;
  return env.DB.prepare("SELECT c.* FROM customer_sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token_hash = ? AND s.expires_at > ?").bind(await sha256(token), now()).first<Row>();
}
export async function requireCustomer(env: Env, request: Request) {
  const me = await currentCustomer(env, request);
  if (!me) throw new ShopError(401, "Please sign in first.", "signed_out");
  return me;
}
export async function endCustomerSession(env: Env, request: Request) {
  const token = tokenOf(request);
  if (token) await env.DB.prepare("DELETE FROM customer_sessions WHERE token_hash = ?").bind(await sha256(token)).run();
}

/* ------------------------------------------------------- joining and signing in */

/** Finds or makes the person behind a mobile number. Used by every order. */
export async function personFor(env: Env, p: { phone: string; name: string; email?: string }) {
  await env.DB.prepare("INSERT INTO customers (id, phone, name, email, created_at, last_seen) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT (phone) DO UPDATE SET last_seen = ?5, email = CASE WHEN customers.email = '' THEN ?4 ELSE customers.email END")
    .bind(randomId(12), p.phone, p.name, p.email ?? "", now())
    .run();
  return (await env.DB.prepare("SELECT id FROM customers WHERE phone = ?").bind(p.phone).first<{ id: string }>())!.id;
}

const offersYes = (yes: boolean) => ({ flag: Number(yes), at: yes ? now() : "" });

export async function join(env: Env, input: unknown) {
  const d = parse(z.object({ phone: phoneField, name: z.string().trim().min(2, "Enter your name.").max(100), email: z.union([z.literal(""), z.email("Check the email address.")]).default(""), pin: pinField, wantsOffers: z.boolean().default(false) }), input);
  const found = await env.DB.prepare("SELECT * FROM customers WHERE phone = ?").bind(d.phone).first<Row>();
  if (found?.pin_hash || found?.google_id) throw new ShopError(409, "This number already has an account. Sign in, or message us if you forgot the PIN.", "has_account");
  const id = found?.id ?? randomId(12);
  const yes = offersYes(d.wantsOffers);
  await env.DB.prepare(
    `INSERT INTO customers (id, phone, name, email, pin_hash, wants_offers, offers_at, created_at, last_seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
     ON CONFLICT (phone) DO UPDATE SET name = ?3, email = CASE WHEN ?4 = '' THEN customers.email ELSE ?4 END, pin_hash = ?5, wants_offers = ?6, offers_at = ?7, last_seen = ?8`,
  ).bind(id, d.phone, d.name, d.email, await hashPin(env, id, d.pin), yes.flag, yes.at, now()).run();
  return id;
}

export async function signIn(env: Env, input: unknown) {
  const d = parse(z.object({ phone: phoneField, pin: z.string().trim().max(12) }), input);
  const wrong = () => new ShopError(401, "That number and PIN don't match.", "bad_pin");
  const me = await env.DB.prepare("SELECT * FROM customers WHERE phone = ? AND pin_hash <> ''").bind(d.phone).first<Row>();
  if (!me) throw wrong();
  if (me.pin_locked > now()) throw new ShopError(429, "Too many tries. Wait 15 minutes, or message us on WhatsApp.", "locked");
  if ((await hashPin(env, me.id, d.pin)) !== me.pin_hash) {
    // Five wrong PINs close the account to guessing for 15 minutes, wherever they come from.
    await env.DB.prepare("UPDATE customers SET pin_locked = CASE WHEN pin_tries >= 4 THEN ?1 ELSE '' END, pin_tries = CASE WHEN pin_tries >= 4 THEN 0 ELSE pin_tries + 1 END WHERE id = ?2").bind(new Date(Date.now() + 15 * 60_000).toISOString(), me.id).run();
    throw wrong();
  }
  return me.id;
}

/* ---------------------------------------------------------------- forgotten PIN */

/** Sends a one-time link to the email on the account. The caller hears the same answer either way. */
export async function forgotPin(env: Env, input: unknown, later: (work: Promise<unknown>) => void) {
  const { phone } = parse(z.object({ phone: phoneField }), input);
  const { key, from, ownDomain } = await mailSetup(env);
  if (!key || !ownDomain) throw new ShopError(409, "Message us on WhatsApp from this number, and we'll send you a new PIN.", "no_mail");
  later(
    (async () => {
      const me = await env.DB.prepare("SELECT id, name, email FROM customers WHERE phone = ? AND email <> '' AND pin_hash <> ''").bind(phone).first<{ id: string; name: string; email: string }>();
      if (!me || (await env.DB.prepare("SELECT 1 FROM customer_links WHERE customer_id = ? AND created_at > ?").bind(me.id, new Date(Date.now() - 120_000).toISOString()).first())) return;
      const token = randomId(32);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM customer_links WHERE expires_at < ? OR customer_id = ?").bind(now(), me.id),
        env.DB.prepare("INSERT INTO customer_links (token_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), me.id, now(), new Date(Date.now() + 30 * 60_000).toISOString()),
      ]);
      const link = `${env.PUBLIC_URL}/account/?reset=${token}`;
      const say = `Hello ${me.name.split(" ")[0] || "there"}, use this link to choose a new PIN for your SAAJ account. It works once, for 30 minutes.`;
      const after = "If you didn't ask for this, ignore this email. Your PIN stays the same.";
      const html = `<!doctype html><html><body style="margin:0;background:#fbf6f7;font:16px/1.6 Arial,sans-serif;color:#1a2238"><div style="max-width:480px;margin:24px auto;padding:28px;background:#ffffff;border-radius:16px"><p style="margin:0 0 16px;font:400 26px Georgia,serif;color:#1d2a4f">SAAJ</p><p>${escapeHtml(say)}</p><p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:14px 26px;border-radius:99px;background:#a8265d;color:#ffffff;font-weight:600;text-decoration:none">Choose a new PIN</a></p><p style="color:#4a5068">${after}</p></div></body></html>`;
      await resend(env, key, "/emails", { from, to: [me.email], subject: "Choose a new SAAJ PIN", text: `${say}\n\n${link}\n\n${after}`, html }, `pin/${(await sha256(token)).slice(0, 40)}`);
    })(),
  );
}

export async function finishPinReset(env: Env, input: unknown) {
  const { token, pin } = parse(z.object({ token: z.string().max(100), pin: pinField }), input);
  const link = await env.DB.prepare("DELETE FROM customer_links WHERE token_hash = ? AND expires_at > ? RETURNING customer_id").bind(await sha256(token), now()).first<{ customer_id: string }>();
  if (!link) throw new ShopError(400, "This link has expired or was already used. Ask for a new one.", "expired");
  await env.DB.batch([
    env.DB.prepare("UPDATE customers SET pin_hash = ?, pin_tries = 0, pin_locked = '' WHERE id = ?").bind(await hashPin(env, link.customer_id, pin), link.customer_id),
    env.DB.prepare("DELETE FROM customer_sessions WHERE customer_id = ?").bind(link.customer_id),
  ]);
  return link.customer_id;
}

/* ------------------------------------------------------------- Google sign-in */

type Jwk = JsonWebKey & { kid: string };
const b64 = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** Checks Google's signed answer ourselves, as Google's guide asks: signature, audience, issuer and time. */
export async function signInWithGoogle(env: Env, input: unknown) {
  const { credential } = parse(z.object({ credential: z.string().max(4000) }), input);
  const clientId = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'google_client'").first<{ value: string }>())?.value;
  if (!clientId) throw new ShopError(400, "Google sign-in isn't switched on.");
  const refuse = () => new ShopError(401, "Google sign-in didn't work. Please try again.", "bad_google");
  const [head, body, signature] = credential.split(".");
  if (!head || !body || !signature) throw refuse();
  let claims: { iss: string; aud: string; exp: number; sub: string; email?: string; email_verified?: boolean; name?: string };
  try {
    const { kid, alg } = JSON.parse(new TextDecoder().decode(b64(head))) as { kid: string; alg: string };
    if (alg !== "RS256") throw refuse();
    const keys = (await (await fetch(env.GOOGLE_KEYS, { cf: { cacheTtl: 3600 } })).json()) as { keys: Jwk[] };
    const jwk = keys.keys.find((k) => k.kid === kid);
    if (!jwk) throw refuse();
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(signature), new TextEncoder().encode(`${head}.${body}`)))) throw refuse();
    claims = JSON.parse(new TextDecoder().decode(b64(body)));
  } catch {
    throw refuse();
  }
  if (claims.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) || claims.exp * 1000 < Date.now()) throw refuse();
  const known = await env.DB.prepare("SELECT id FROM customers WHERE google_id = ?").bind(claims.sub).first<{ id: string }>();
  if (known) return known.id;
  const id = randomId(12);
  await env.DB.prepare("INSERT INTO customers (id, name, email, google_id, created_at, last_seen) VALUES (?1, ?2, ?3, ?4, ?5, ?5)").bind(id, claims.name ?? "", claims.email_verified ? (claims.email ?? "") : "", claims.sub, now()).run();
  return id;
}

/* ------------------------------------------------------------ the account page */

export async function account(env: Env, me: Row) {
  const [{ results: orders }, count, offers] = await Promise.all([
    env.DB.prepare("SELECT id FROM orders WHERE customer_id = ? AND in_account = 1 ORDER BY number DESC LIMIT 50").bind(me.id).all<{ id: string }>(),
    orderCount(env, me.id),
    offersFor(env, me.id),
  ]);
  const last = await env.DB.prepare("SELECT address, city, state, pincode FROM orders WHERE customer_id = ? AND in_account = 1 AND address <> '' ORDER BY number DESC LIMIT 1").bind(me.id).first();
  return {
    name: me.name, phone: me.phone ?? "", email: me.email, wantsOffers: me.wants_offers === 1, group: groupOf(count), offers, address: last,
    orders: await Promise.all(orders.map(async ({ id }) => ({ id, ...(await customerOrder(env, id)) }))),
  };
}

const orderCount = async (env: Env, id: string) => (await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE customer_id = ? AND status <> 'cancelled'").bind(id).first<{ n: number }>())!.n;

export async function updateAccount(env: Env, me: Row, input: unknown) {
  const d = parse(z.object({ name: z.string().trim().min(2, "Enter your name.").max(100).optional(), email: z.union([z.literal(""), z.email("Check the email address.")]).optional(), phone: phoneField.optional(), wantsOffers: z.boolean().optional() }), input);
  if (d.phone && d.phone !== me.phone) {
    if (me.phone) throw new ShopError(400, "Message us on WhatsApp to change your number.");
    if (await env.DB.prepare("SELECT 1 FROM customers WHERE phone = ?").bind(d.phone).first()) throw new ShopError(409, "This number already has an account or an order with us. Message us on WhatsApp and we'll join them.", "has_account");
  }
  const yes = d.wantsOffers === undefined ? { flag: me.wants_offers, at: me.offers_at } : d.wantsOffers && me.wants_offers ? { flag: 1, at: me.offers_at } : offersYes(d.wantsOffers);
  await env.DB.prepare("UPDATE customers SET name = ?, email = ?, phone = ?, wants_offers = ?, offers_at = ? WHERE id = ?").bind(d.name ?? me.name, d.email ?? me.email, d.phone ?? me.phone, yes.flag, yes.at, me.id).run();
  return account(env, (await env.DB.prepare("SELECT * FROM customers WHERE id = ?").bind(me.id).first<Row>())!);
}

/** The private order link is proof enough to add that order to the account. */
export async function claimOrder(env: Env, me: Row, orderId: string) {
  if (orderId.length < 20) throw new ShopError(404, "We couldn't find that order.", "not_found");
  const order = await getOrder(env, orderId);
  const owner = await env.DB.prepare("SELECT in_account, customer_id FROM orders WHERE id = ?").bind(order.id).first<{ in_account: number; customer_id: string | null }>();
  if (owner?.in_account && owner.customer_id !== me.id) throw new ShopError(409, "This order is already in another account.");
  await env.DB.prepare("UPDATE orders SET customer_id = ?, in_account = 1 WHERE id = ?").bind(me.id, order.id).run();
}

/** One click in an email stops offers. The link can do nothing else. */
export async function stopOffers(env: Env, id: string, key: string) {
  if (key !== (await stopKey(env, id))) throw new ShopError(400, "This link isn't complete. Open it again from the email.");
  await env.DB.batch([env.DB.prepare("UPDATE customers SET wants_offers = 0, offers_at = '' WHERE id = ?").bind(id), env.DB.prepare("DELETE FROM message_sends WHERE customer_id = ? AND status = 'waiting'").bind(id)]);
}
export const stopKey = async (env: Env, id: string) => (await hashPin(env, id, "stop-offers")).slice(0, 32);

/* ------------------------------------------------------------- the team's view */

const GROUP_SQL: Record<Group, string> = { everyone: "1 = 1", new: `${COUNTED} = 0`, first: `${COUNTED} = 1`, second: `${COUNTED} = 2`, regular: `${COUNTED} >= 3` };

export async function listCustomers(env: Env, opts: { group?: Group; search?: string } = {}) {
  const q = opts.search?.trim() ?? "";
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const digits = q.replace(/\D/g, "").slice(-10);
  const [{ results }, counts] = await Promise.all([
    env.DB.prepare(
      `SELECT c.id, c.phone, c.name, c.email, c.wants_offers, c.note, c.created_at, (c.pin_hash <> '' OR c.google_id IS NOT NULL) AS has_account, ${COUNTED} AS orders,
         (SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.customer_id = c.id) AS spent,
         (SELECT MAX(o.created_at) FROM orders o WHERE o.customer_id = c.id) AS last_order
       FROM customers c WHERE ${GROUP_SQL[opts.group ?? "everyone"]} AND (?1 = '' OR c.name LIKE ?2 ESCAPE '\\' OR c.email LIKE ?2 ESCAPE '\\' OR (LENGTH(?3) >= 3 AND c.phone LIKE '%' || ?3 || '%'))
       ORDER BY COALESCE(last_order, c.created_at) DESC LIMIT 300`,
    ).bind(q, like, digits).all<Record<string, string | number | null>>(),
    env.DB.prepare(`SELECT ${GROUPS.map((g) => `COALESCE(SUM(${GROUP_SQL[g]}), 0) AS "${g}"`).join(", ")}, COALESCE(SUM(c.wants_offers), 0) AS offers FROM customers c`).first<Record<Group | "offers", number>>(),
  ]);
  return {
    counts: counts!,
    customers: results.map((r) => ({
      id: r.id as string, phone: (r.phone ?? "") as string, name: r.name as string, email: r.email as string, wantsOffers: r.wants_offers === 1, note: r.note as string, joinedAt: r.created_at as string,
      hasAccount: r.has_account === 1, orders: r.orders as number, spent: r.spent as number, lastOrder: r.last_order as string | null, group: groupOf(r.orders as number),
    })),
  };
}

export async function saveCustomerNote(env: Env, id: string, input: unknown) {
  const { note } = parse(z.object({ note: z.string().trim().max(600) }), input);
  await env.DB.prepare("UPDATE customers SET note = ? WHERE id = ?").bind(note, id).run();
}

/** For a customer who forgot their PIN and wrote to SAAJ from their own WhatsApp. */
export async function resetPin(env: Env, id: string) {
  const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900_000 + 100_000);
  const done = await env.DB.prepare("UPDATE customers SET pin_hash = ?, pin_tries = 0, pin_locked = '' WHERE id = ? AND phone IS NOT NULL").bind(await hashPin(env, id, pin), id).run();
  if (!done.meta.changes) throw new ShopError(400, "This customer has no mobile number yet.");
  await env.DB.prepare("DELETE FROM customer_sessions WHERE customer_id = ?").bind(id).run();
  return { pin };
}

/* -------------------------------------------------------------------- offers */

type OfferRow = { code: string; title: string; percent: number | null; amount: number | null; min_total: number; audience: string; ends_on: string; active: number; used: number };
const indiaDay = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const toOffer = (r: OfferRow) => ({ code: r.code, title: r.title, percent: r.percent, amount: r.amount, minTotal: r.min_total, audience: r.audience, endsOn: r.ends_on, active: r.active === 1, over: r.ends_on !== "" && r.ends_on < indiaDay(), used: r.used });

export async function listOffers(env: Env) {
  const { results } = await env.DB.prepare("SELECT f.*, (SELECT COUNT(*) FROM orders o WHERE o.offer_code = f.code AND o.status <> 'cancelled') AS used FROM offers f ORDER BY f.active DESC, f.created_at DESC").all<OfferRow>();
  return results.map(toOffer);
}

export async function saveOffer(env: Env, input: unknown) {
  const d = parse(
    z.object({
      code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers for the code."),
      title: z.string().trim().min(3, "Say what the offer is.").max(80),
      percent: z.number().int().min(1).max(90, "At most 90%.").nullable(), amount: z.number().int().positive().max(100_000).nullable(),
      minTotal: z.number().int().min(0).max(1_000_000).default(0), audience: z.enum(["everyone", "first", "second", "regular"]),
      endsOn: z.union([z.literal(""), z.iso.date("Choose a date.")]).default(""), active: z.boolean().default(true),
    }),
    input,
  );
  if ((d.percent == null) === (d.amount == null)) throw new ShopError(400, "Give either a percentage or an amount in rupees.");
  await env.DB.prepare(
    "INSERT INTO offers (code, title, percent, amount, min_total, audience, ends_on, active, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT (code) DO UPDATE SET title = ?2, percent = ?3, amount = ?4, min_total = ?5, audience = ?6, ends_on = ?7, active = ?8",
  ).bind(d.code, d.title, d.percent, d.amount, d.minTotal, d.audience, d.endsOn, Number(d.active), now()).run();
  return listOffers(env);
}
export async function deleteOffer(env: Env, code: string) {
  await env.DB.prepare("DELETE FROM offers WHERE code = ?").bind(code).run();
  return listOffers(env);
}

/** "first" is for someone's first order, "second" for their second, "regular" from the fourth on. */
const fits = (audience: string, past: number) => audience === "everyone" || (audience === "first" && past === 0) || (audience === "second" && past === 1) || (audience === "regular" && past >= 3);

/** Offers worth showing to every visitor. The ones for returning customers stay in their account. */
export const publicOffers = async (env: Env) =>
  (await listOffers(env)).filter((o) => o.active && !o.over && (o.audience === "everyone" || o.audience === "first")).slice(0, 3).map(({ code, title, minTotal, endsOn }) => ({ code, title, minTotal, endsOn }));

async function offersFor(env: Env, id: string) {
  const past = await orderCount(env, id);
  return (await listOffers(env)).filter((o) => o.active && !o.over && fits(o.audience, past)).map(({ code, title, minTotal, endsOn }) => ({ code, title, minTotal, endsOn }));
}

/** Works out the discount, or says plainly why the code can't be used. */
export async function useOffer(env: Env, typed: string, itemsTotal: number | null, phone: string, customerId = "") {
  const code = typed.trim().toUpperCase();
  const row = await env.DB.prepare("SELECT f.*, 0 AS used FROM offers f WHERE code = ?").bind(code).first<OfferRow>();
  const offer = row && toOffer(row);
  if (!offer || !offer.active || offer.over) throw new ShopError(400, "That code isn't valid any more.", "bad_offer");
  if (itemsTotal == null) throw new ShopError(400, "This code can be used once every saree in your bag has a price.", "bad_offer");
  if (itemsTotal < offer.minTotal) throw new ShopError(400, `This code is for orders of ₹${offer.minTotal.toLocaleString("en-IN")} or more.`, "bad_offer");
  if (offer.audience !== "everyone") {
    if (!phone && !customerId) return { code, title: offer.title, discount: 0, needsPhone: true };
    const past = (await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE (phone = ?1 OR customer_id = ?2) AND status <> 'cancelled'").bind(phone, customerId).first<{ n: number }>())!.n;
    if (!fits(offer.audience, past)) throw new ShopError(400, offer.audience === "first" ? "This code is for a first order." : offer.audience === "second" ? "This code is for a second order." : "This code is for our regular customers.", "bad_offer");
  }
  const discount = Math.min(itemsTotal, offer.percent != null ? Math.round((itemsTotal * offer.percent) / 100) : offer.amount!);
  return { code, title: offer.title, discount, needsPhone: false };
}

/** The bag asks this before the order is placed. */
export async function checkOffer(env: Env, input: unknown, customerId = "") {
  const d = parse(z.object({ code: z.string().max(30), itemsTotal: z.number().int().nullable(), phone: z.string().max(20).default("") }), input);
  return useOffer(env, d.code, d.itemsTotal, phoneField.safeParse(d.phone).data ?? "", customerId);
}

export async function customerSettings(env: Env) {
  return { googleClientId: (await env.DB.prepare("SELECT value FROM settings WHERE key = 'google_client'").first<{ value: string }>())?.value ?? "" };
}
export async function saveGoogleClient(env: Env, input: unknown) {
  const { clientId } = parse(z.object({ clientId: z.union([z.literal(""), z.string().trim().regex(/^[\w-]+\.apps\.googleusercontent\.com$/, "It ends with .apps.googleusercontent.com.")]) }), input);
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('google_client', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(clientId).run();
  return customerSettings(env);
}
