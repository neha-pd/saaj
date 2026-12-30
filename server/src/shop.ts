/**
 * The shop's rules: sarees, stock, orders and payments.
 *
 * The dashboard, the website and the Gemini tools all call these functions, so a
 * rule (for example "don't sell more than we have") is written once and holds everywhere.
 */
import { z } from "zod";
import { hexFor } from "../../src/lib/colours";
import { personFor, useOffer } from "./customers";
import { readTracking, trackingLink } from "./couriers";
import { ShopError, now, randomId, rupees, sha256, slugify } from "./util";

/** Whoever is making a change. `label` is what the order history shows. */
export type Actor = { id: string; label: string; role: "owner" | "staff" };

export const COLLECTIONS = ["new-arrivals", "festive-edit", "zari-and-buti", "embroidered", "everyday-elegance"] as const;
export const STATUSES = ["new", "confirmed", "shipped", "delivered", "cancelled"] as const;
export const METHODS = ["upi", "bank", "cash", "other"] as const;
export const QUEUES = ["new", "collect", "ship", "shipped", "done", "cancelled", "all"] as const;
export type Status = (typeof STATUSES)[number];
export type Queue = (typeof QUEUES)[number];

export const MAX_PHOTOS = 12;
export const MAX_QTY = 10;

/* ------------------------------------------------------------------ sarees */

type SareeRow = {
  slug: string; name: string; code: string | null; price: number | null; mrp: number | null; stock: number | null;
  description: string; fabric: string; weave: string; length: string; blouse_piece: string; care: string; border: string; pallu: string;
  badge: string; instagram_url: string; collections: string; colours: string; photos: string;
  rank: number; hidden: number; name_is_placeholder: number; added: string; updated_at: string;
};

/** `own`: SAAJ's own photo of the saree, not a styled one. The website says so on the photo. */
export type Photo = { src: string; alt: string; width: number; height: number; own?: boolean };

const toSaree = (r: SareeRow) => ({
  slug: r.slug,
  name: r.name,
  code: r.code,
  price: r.price,
  mrp: r.mrp,
  stock: r.stock,
  description: r.description,
  fabric: r.fabric,
  weave: r.weave,
  length: r.length,
  blousePiece: r.blouse_piece,
  care: r.care,
  border: r.border,
  pallu: r.pallu,
  badge: r.badge,
  instagramUrl: r.instagram_url,
  collections: JSON.parse(r.collections) as string[],
  colours: JSON.parse(r.colours) as { name: string; hex: string }[],
  photos: JSON.parse(r.photos) as Photo[],
  rank: r.rank,
  hidden: r.hidden === 1,
  nameIsPlaceholder: r.name_is_placeholder === 1,
  added: r.added,
  updatedAt: r.updated_at,
});
export type Saree = ReturnType<typeof toSaree>;

const text = (max: number) => z.string().trim().max(max);

export const sareeFields = {
  name: text(120).min(1, "Give the saree a name."),
  code: text(40).nullable(),
  price: z.number().int().positive("The price must be more than zero.").max(10_000_000).nullable(),
  /** The usual price, shown crossed out. Only meaningful when it is above the selling price. */
  mrp: z.number().int().positive().max(10_000_000).nullable(),
  stock: z.number().int().min(0, "Stock can't be below zero.").max(10_000).nullable(),
  description: text(3000),
  fabric: text(120),
  weave: text(120),
  length: text(120),
  blousePiece: text(120),
  care: text(500),
  border: text(120),
  pallu: text(160),
  badge: text(40),
  instagramUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, hostname: /(^|\.)instagram\.com$/, error: "Use an instagram.com link." })]),
  collections: z.array(z.enum(COLLECTIONS)).max(COLLECTIONS.length),
  /** The shade is optional, so staff can simply say "navy" in chat. */
  colours: z.array(z.object({ name: text(40).min(1), hex: z.string().regex(/^#[0-9a-f]{6}$/i, "Pick a colour.").optional() }).transform((c) => ({ name: c.name, hex: c.hex ?? hexFor(c.name) ?? "#8c8c8e" }))).max(8),
  photos: z.array(z.object({ src: z.string().regex(/^\/(photos|site|ig|uploads)\/[\w./-]+$/), alt: text(200), width: z.number().int().positive(), height: z.number().int().positive(), own: z.boolean().optional() })).max(MAX_PHOTOS),
  rank: z.number().int().min(1).max(999),
  hidden: z.boolean(),
  nameIsPlaceholder: z.boolean(),
};
const sareeChanges = z.object(sareeFields).partial();
export type SareeChanges = z.infer<typeof sareeChanges>;

const COLUMN: Record<keyof SareeChanges, string> = {
  name: "name", code: "code", price: "price", mrp: "mrp", stock: "stock", description: "description", fabric: "fabric", weave: "weave",
  length: "length", blousePiece: "blouse_piece", care: "care", border: "border", pallu: "pallu", badge: "badge", instagramUrl: "instagram_url",
  collections: "collections", colours: "colours", photos: "photos", rank: "rank", hidden: "hidden", nameIsPlaceholder: "name_is_placeholder",
};

/** Turns a zod failure into one plain sentence. */
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join(" ");
  throw new ShopError(400, issue.message.startsWith("Invalid") || issue.message.startsWith("Too") ? `Check "${field}": ${issue.message}` : issue.message);
}

const cell = (value: unknown) =>
  typeof value === "boolean" ? Number(value) : Array.isArray(value) ? JSON.stringify(value) : value === undefined ? null : (value as string | number | null);

export async function listSarees(env: Env, opts: { search?: string; onlyVisible?: boolean } = {}) {
  const { results } = await env.DB.prepare(`SELECT * FROM sarees ${opts.onlyVisible ? "WHERE hidden = 0" : ""} ORDER BY added DESC, slug`).all<SareeRow>();
  const words = (opts.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return results.map(toSaree).filter((s) => {
    const all = [s.name, s.code, s.slug, s.fabric, s.weave, s.border, s.pallu, s.description, ...s.colours.map((c) => c.name), ...s.collections].join(" ").toLowerCase();
    return words.every((w) => all.includes(w));
  });
}

/** Finds a saree by its web name (slug) or SAAJ's own code. */
export async function getSaree(env: Env, ref: string) {
  const row = await env.DB.prepare("SELECT * FROM sarees WHERE slug = ?1 OR code = ?1 COLLATE NOCASE").bind(ref.trim()).first<SareeRow>();
  if (!row) throw new ShopError(404, `No saree found for "${ref}".`, "not_found");
  return toSaree(row);
}

export async function createSaree(env: Env, input: unknown) {
  const data = parse(z.object({ ...sareeFields }).partial().required({ name: true }), input);
  if (data.code === "") data.code = null;
  const photos = data.photos ?? [];
  // A saree with no photo stays hidden: the shop can't show an empty frame.
  const row = { ...data, photos, hidden: photos.length === 0 ? true : (data.hidden ?? false) };
  const base = slugify(data.name);
  const taken = new Set(
    (await env.DB.prepare("SELECT slug FROM sarees WHERE slug = ?1 OR slug LIKE ?1 || '-%'").bind(base).all<{ slug: string }>()).results.map((r) => r.slug),
  );
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

  const keys = (Object.keys(row) as (keyof typeof row)[]).filter((k) => row[k] !== undefined);
  const columns = ["slug", "added", "updated_at", ...keys.map((k) => COLUMN[k])];
  await env.DB.prepare(`INSERT INTO sarees (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
    .bind(slug, now().slice(0, 10), now(), ...keys.map((k) => cell(row[k])))
    .run()
    .catch(explainSareeError);
  return getSaree(env, slug);
}

export async function updateSaree(env: Env, ref: string, input: unknown) {
  const saree = await getSaree(env, ref);
  const data = parse(sareeChanges, input);
  if (data.code === "") data.code = null;
  const photos = data.photos ?? saree.photos;
  if (photos.length === 0) {
    if (data.hidden === false) throw new ShopError(400, "Add at least one photo before showing this saree on the site.", "needs_photo");
    data.hidden = true;
  }
  const keys = (Object.keys(data) as (keyof SareeChanges)[]).filter((k) => data[k] !== undefined);
  if (keys.length) {
    await env.DB.prepare(`UPDATE sarees SET ${keys.map((k) => `${COLUMN[k]} = ?`).join(", ")}, updated_at = ? WHERE slug = ?`)
      .bind(...keys.map((k) => cell(data[k])), now(), saree.slug)
      .run()
      .catch(explainSareeError);
  }
  return getSaree(env, saree.slug);
}

function explainSareeError(e: Error): never {
  if (/UNIQUE.*sarees\.code/.test(e.message)) throw new ShopError(409, "Another saree already uses that code.", "duplicate");
  throw e;
}

/** Adds or takes away pieces in one step, so two people changing stock at once can't overwrite each other. */
export async function adjustStock(env: Env, ref: string, change: number) {
  const saree = await getSaree(env, ref);
  if (saree.stock == null) throw new ShopError(400, `Stock isn't counted for ${saree.name} yet. Set a number first.`);
  const done = await env.DB.prepare("UPDATE sarees SET stock = stock + ?1, updated_at = ?2 WHERE slug = ?3 AND stock + ?1 >= 0")
    .bind(change, now(), saree.slug)
    .run();
  if (!done.meta.changes) throw new ShopError(409, `${saree.name} has only ${saree.stock} in stock.`, "sold_out");
  return getSaree(env, saree.slug);
}

export async function deleteSaree(env: Env, ref: string) {
  const saree = await getSaree(env, ref);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM upload_links WHERE slug = ?").bind(saree.slug),
    env.DB.prepare("DELETE FROM sarees WHERE slug = ?").bind(saree.slug),
  ]);
  return saree;
}

/** What the public website is allowed to see. */
export async function publicCatalogue(env: Env) {
  const [sarees, settings] = await Promise.all([listSarees(env, { onlyVisible: true }), getSettings(env)]);
  return {
    ordersOpen: settings.ordersOpen,
    products: sarees.map((s, i) => ({
      slug: s.slug,
      name: s.name,
      nameIsPlaceholder: s.nameIsPlaceholder,
      price: s.price,
      ...(s.mrp != null && s.price != null && s.mrp > s.price && { mrp: s.mrp }),
      left: s.stock == null ? null : Math.min(s.stock, MAX_QTY),
      images: s.photos,
      colours: s.colours,
      description: s.description,
      fabric: s.fabric || null,
      weave: s.weave || null,
      length: s.length || null,
      blousePiece: s.blousePiece || null,
      care: s.care || null,
      border: s.border || null,
      pallu: s.pallu || null,
      collections: s.collections,
      listedOrder: i + 1,
      rank: s.rank,
      ...(s.badge && { badge: s.badge }),
      ...(s.instagramUrl && { instagramUrl: s.instagramUrl }),
    })),
  };
}

/* ----------------------------------------------------------- photo upload links */

/** A 24-hour link that lets someone add photos to one saree without signing in. */
export async function createUploadLink(env: Env, ref: string, actor: Actor) {
  const saree = await getSaree(env, ref);
  const token = randomId(24);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM upload_links WHERE expires_at < ?").bind(now()),
    env.DB.prepare("INSERT INTO upload_links (token_hash, slug, created_by, expires_at) VALUES (?, ?, ?, ?)")
      .bind(await sha256(token), saree.slug, actor.label, new Date(Date.now() + 24 * 3600_000).toISOString()),
  ]);
  return { saree, url: `${env.PUBLIC_URL}/upload/?t=${token}` };
}

export async function sareeForUploadLink(env: Env, token: string) {
  const link = await env.DB.prepare("SELECT slug FROM upload_links WHERE token_hash = ? AND expires_at > ?").bind(await sha256(token), now()).first<{ slug: string }>();
  if (!link) throw new ShopError(403, "This upload link has expired. Ask for a new one.", "expired");
  return getSaree(env, link.slug);
}

/** Adds one photo in a single step, so several uploads at once all land. */
export async function addPhoto(env: Env, slug: string, photo: Photo) {
  const done = await env.DB.prepare(
    "UPDATE sarees SET photos = json_insert(photos, '$[#]', json(?1)), updated_at = ?2 WHERE slug = ?3 AND json_array_length(photos) < ?4",
  )
    .bind(JSON.stringify(photo), now(), slug, MAX_PHOTOS)
    .run();
  if (!done.meta.changes) throw new ShopError(400, `A saree can have up to ${MAX_PHOTOS} photos.`);
  return getSaree(env, slug);
}

/** Colours found in the photo. Skipped when staff chose some in the meantime. */
export async function fillColours(env: Env, slug: string, colours: { name: string; hex: string }[]) {
  if (colours.length) await env.DB.prepare("UPDATE sarees SET colours = ?, updated_at = ? WHERE slug = ? AND colours = '[]'").bind(JSON.stringify(colours), now(), slug).run();
  return getSaree(env, slug);
}

/* ------------------------------------------------------------------ orders */

type OrderRow = {
  id: string; number: number; source: string; status: Status; customer_name: string; phone: string; email: string; address: string;
  city: string; state: string; pincode: string; customer_note: string; shipping: number | null; discount: number; courier: string;
  tracking: string; tracking_url: string; alert: string; offer_code: string; created_at: string; updated_at: string; items_total: number | null; paid: number;
};

/** Indian mobile numbers only: accepts +91, 0 and spaces, keeps the 10 digits. */
const phone = z.string().transform((v, ctx) => {
  const digits = v.replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "");
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." });
  return z.NEVER;
});

const orderItem = z.object({ slug: z.string().max(80), colour: text(40).optional(), qty: z.number().int().min(1).max(MAX_QTY), price: z.number().int().positive().optional() });

export const websiteOrder = z.object({
  items: z.array(orderItem.omit({ price: true })).min(1, "Your bag is empty.").max(20),
  name: text(100).min(2, "Enter your full name."),
  phone,
  email: z.union([z.literal(""), z.email("Check the email address.")]).default(""),
  address: text(400).min(8, "Enter your full address: house, street and area."),
  city: text(80).min(2, "Enter your city or town."),
  state: text(60).min(2, "Choose your state."),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter the 6-digit PIN code."),
  note: text(600).default(""),
  key: z.uuid(),
  offer: z.string().trim().max(30).default(""),
  /** They said yes to news and offers. */
  wantsOffers: z.boolean().default(false),
  /** The total the customer saw. If our price differs, we ask them to look again instead of charging a surprise. */
  expectedTotal: z.number().int().nullable(),
});

/** Orders staff take on Instagram, WhatsApp or at a stall. The address can follow later. */
export const staffOrder = z.object({
  items: z.array(orderItem).min(1, "Add at least one saree.").max(20),
  name: text(100).min(1, "Enter the customer's name."),
  phone,
  email: z.union([z.literal(""), z.email("Check the email address.")]).default(""),
  address: text(400).default(""),
  city: text(80).default(""),
  state: text(60).default(""),
  pincode: z.union([z.literal(""), z.string().trim().regex(/^[1-9]\d{5}$/, "Enter the 6-digit PIN code.")]).default(""),
  note: text(600).default(""),
  key: z.uuid().optional(),
});

const CUSTOMER: Actor = { id: "customer", label: "Customer", role: "staff" };

export async function placeWebsiteOrder(env: Env, input: unknown, alert = false, account: { id: string; phone: string | null } | null = null) {
  const data = parse(websiteOrder, input);
  if (!(await getSettings(env)).ordersOpen) throw new ShopError(503, "We've paused website orders for now. Please message us on WhatsApp.", "closed");
  return createOrder(env, data, "website", CUSTOMER, { visibleOnly: true, expectedTotal: data.expectedTotal, alert, account, offer: data.offer, wantsOffers: data.wantsOffers });
}

export async function placeStaffOrder(env: Env, input: unknown, actor: Actor) {
  return createOrder(env, parse(staffOrder, input), "staff", actor, { visibleOnly: false });
}

async function createOrder(
  env: Env,
  data: Omit<z.infer<typeof staffOrder>, "items"> & { items: { slug: string; colour?: string; qty: number; price?: number }[] },
  source: "website" | "staff",
  actor: Actor,
  opts: { visibleOnly: boolean; expectedTotal?: number | null; alert?: boolean; account?: { id: string; phone: string | null } | null; offer?: string; wantsOffers?: boolean },
) {
  if (data.key) {
    const existing = await env.DB.prepare("SELECT id FROM orders WHERE idempotency_key = ?").bind(data.key).first<{ id: string }>();
    if (existing) return getOrder(env, existing.id);
  }

  const lines = await Promise.all(data.items.map(async (item) => ({ item, saree: await getSaree(env, item.slug).catch(() => null) })));
  const wanted = new Map<string, number>();
  for (const { item, saree } of lines) {
    if (!saree || (opts.visibleOnly && saree.hidden)) throw new ShopError(409, "A saree in your bag is no longer available. Please remove it and try again.", "gone");
    wanted.set(saree.slug, (wanted.get(saree.slug) ?? 0) + item.qty);
    if (saree.stock != null && wanted.get(saree.slug)! > saree.stock) {
      throw new ShopError(409, saree.stock === 0 ? `${saree.name} has just sold out.` : `Only ${saree.stock} of ${saree.name} left.`, "sold_out");
    }
  }

  const priced = lines.map(({ item, saree }) => ({ item, saree: saree!, price: item.price ?? saree!.price }));
  const itemsTotal = priced.every((l) => l.price != null) ? priced.reduce((sum, l) => sum + l.price! * l.item.qty, 0) : null;
  const offer = opts.offer ? await useOffer(env, opts.offer, itemsTotal, data.phone, opts.account?.id) : null;
  if (opts.expectedTotal !== undefined) {
    const total = itemsTotal == null ? null : itemsTotal - (offer?.discount ?? 0);
    if (total !== opts.expectedTotal) throw new ShopError(409, "A price has changed since you opened this page. Please check the new total.", "price_changed");
  }

  // Whoever is signed in owns the order, even a gift to another number. Otherwise it belongs to the person behind the number.
  const customerId = opts.account?.id ?? (await personFor(env, data));
  if (opts.account && !opts.account.phone) {
    await env.DB.prepare("UPDATE customers SET phone = ?1 WHERE id = ?2 AND phone IS NULL AND NOT EXISTS (SELECT 1 FROM customers WHERE phone = ?1)").bind(data.phone, customerId).run();
  }
  const id = randomId(18);
  const at = now();
  const statements = [
    env.DB.prepare(
      `INSERT INTO orders (id, number, source, customer_name, phone, email, address, city, state, pincode, customer_note, idempotency_key, created_at, updated_at, alert, customer_id, in_account, discount, offer_code)
       SELECT ?1, COALESCE(MAX(number), 1000) + 1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13, ?14, ?15, ?16, ?17 FROM orders`,
    ).bind(id, source, data.name, data.phone, data.email, data.address, data.city, data.state, data.pincode, data.note, data.key ?? null, at, opts.alert ? "waiting" : "", customerId, Number(Boolean(opts.account)), offer?.discount ?? 0, offer?.code ?? ""),
    ...priced.flatMap(({ item, saree, price }) => [
      env.DB.prepare(
        `INSERT INTO order_items (order_id, slug, name, colour, photo, qty, price, held)
         SELECT ?1, slug, name, ?2, ?3, ?4, ?5, stock IS NOT NULL FROM sarees WHERE slug = ?6`,
      ).bind(id, item.colour ?? "", saree.photos[0]?.src ?? "", item.qty, price, saree.slug),
      // The database refuses stock below zero, which cancels this whole group of writes.
      env.DB.prepare("UPDATE sarees SET stock = stock - ?1, updated_at = ?2 WHERE slug = ?3 AND stock IS NOT NULL").bind(item.qty, at, saree.slug),
    ]),
    event(env, id, actor, source === "website" ? `Placed the order on the website${offer ? ` with the code ${offer.code} (${rupees(offer.discount)} off)` : ""}` : "Added the order"),
    ...(opts.wantsOffers ? [env.DB.prepare("UPDATE customers SET wants_offers = 1, offers_at = CASE WHEN offers_at = '' THEN ?1 ELSE offers_at END, email = CASE WHEN email = '' THEN ?2 ELSE email END WHERE id = ?3").bind(at, data.email, customerId)] : []),
  ];

  try {
    await env.DB.batch(statements);
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (/CHECK constraint failed/.test(message)) throw new ShopError(409, "Someone just bought the last piece. Please check your bag.", "sold_out");
    if (/UNIQUE.*idempotency_key/.test(message)) {
      const twin = await env.DB.prepare("SELECT id FROM orders WHERE idempotency_key = ?").bind(data.key!).first<{ id: string }>();
      if (twin) return getOrder(env, twin.id);
    }
    throw e;
  }
  return getOrder(env, id);
}

const event = (env: Env, orderId: string, actor: Actor, what: string) =>
  env.DB.prepare("INSERT INTO order_events (order_id, at, who, what) VALUES (?, ?, ?, ?)").bind(orderId, now(), actor.label, what);

const touch = (env: Env, orderId: string) => env.DB.prepare("UPDATE orders SET updated_at = ? WHERE id = ?").bind(now(), orderId);

function money(r: OrderRow) {
  const total = r.items_total == null ? null : Math.max(0, r.items_total + (r.shipping ?? 0) - r.discount);
  const due = total == null ? null : total - r.paid;
  return {
    itemsTotal: r.items_total,
    shipping: r.shipping,
    discount: r.discount,
    total,
    paid: r.paid,
    due,
    /** price_needed: a saree on this order has no price yet, so there is nothing to collect. */
    payment: total == null ? "price_needed" : due! <= 0 ? "paid" : r.paid > 0 ? "part_paid" : "unpaid",
  };
}

const toOrder = (r: OrderRow) => ({
  id: r.id,
  number: `SAAJ-${r.number}`,
  source: r.source,
  status: r.status,
  customer: { name: r.customer_name, phone: r.phone, email: r.email, address: r.address, city: r.city, state: r.state, pincode: r.pincode },
  customerNote: r.customer_note,
  courier: r.courier,
  tracking: r.tracking,
  trackingLink: trackingLink({ courier: r.courier, tracking: r.tracking, url: r.tracking_url }),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  ...money(r),
});

const ORDER_SELECT = "SELECT o.*, t.items_total, t.paid FROM orders o JOIN order_totals t ON t.order_id = o.id";
const TOTAL = "MAX(0, t.items_total + COALESCE(o.shipping, 0) - o.discount)";

const QUEUE_SQL: Record<Queue, string> = {
  new: "o.status = 'new'",
  collect: `o.status <> 'cancelled' AND (t.items_total IS NULL OR ${TOTAL} > t.paid)`,
  ship: `o.status IN ('new','confirmed') AND t.items_total IS NOT NULL AND ${TOTAL} <= t.paid`,
  shipped: "o.status = 'shipped'",
  done: "o.status = 'delivered'",
  cancelled: "o.status = 'cancelled'",
  all: "1 = 1",
};

/** Accepts the private id, "SAAJ-1001" or "1001". */
export async function getOrder(env: Env, ref: string) {
  const number = /^(?:SAAJ-?)?(\d{4,9})$/i.exec(ref.trim())?.[1];
  const row = await env.DB.prepare(`${ORDER_SELECT} WHERE ${number ? "o.number = ?" : "o.id = ?"}`).bind(number ? Number(number) : ref.trim()).first<OrderRow>();
  if (!row) throw new ShopError(404, `No order found for "${ref}".`, "not_found");
  const [items, payments, events] = await env.DB.batch([
    env.DB.prepare("SELECT id, slug, name, colour, photo, qty, price FROM order_items WHERE order_id = ? ORDER BY id").bind(row.id),
    env.DB.prepare("SELECT id, amount, method, reference, received_at AS receivedAt, recorded_by AS recordedBy FROM payments WHERE order_id = ? ORDER BY id").bind(row.id),
    env.DB.prepare("SELECT at, who, what FROM order_events WHERE order_id = ? ORDER BY id DESC").bind(row.id),
  ]);
  return {
    ...toOrder(row),
    alert: row.alert,
    offerCode: row.offer_code,
    pastOrders: (await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE customer_id = (SELECT customer_id FROM orders WHERE id = ?1) AND id <> ?1 AND status <> 'cancelled'").bind(row.id).first<{ n: number }>())!.n,
    items: items.results as { id: number; slug: string; name: string; colour: string; photo: string; qty: number; price: number | null }[],
    payments: payments.results as { id: number; amount: number; method: string; reference: string; receivedAt: string; recordedBy: string }[],
    events: events.results as { at: string; who: string; what: string }[],
  };
}
export type Order = Awaited<ReturnType<typeof getOrder>>;

export async function listOrders(env: Env, opts: { queue?: Queue; search?: string; before?: number; limit?: number } = {}) {
  const where = [QUEUE_SQL[opts.queue ?? "all"]];
  const binds: (string | number)[] = [];
  const q = opts.search?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(
      `(o.customer_name LIKE ? ESCAPE '\\' OR o.city LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.name LIKE ? ESCAPE '\\')${digits.length >= 3 ? " OR o.phone LIKE ? OR CAST(o.number AS TEXT) = ?" : ""})`,
    );
    binds.push(like, like, like, ...(digits.length >= 3 ? [`%${digits.slice(-10)}%`, digits] : []));
  }
  if (opts.before) {
    where.push("o.number < ?");
    binds.push(opts.before);
  }
  const limit = Math.min(opts.limit ?? 50, 200);
  const { results } = await env.DB.prepare(
    `SELECT o.*, t.items_total, t.paid,
       (SELECT group_concat(i.name || CASE WHEN i.qty > 1 THEN ' × ' || i.qty ELSE '' END, ', ') FROM order_items i WHERE i.order_id = o.id) AS summary,
       (SELECT i.photo FROM order_items i WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS photo,
       (SELECT SUM(i.qty) FROM order_items i WHERE i.order_id = o.id) AS pieces
     FROM orders o JOIN order_totals t ON t.order_id = o.id WHERE ${where.join(" AND ")} ORDER BY o.number DESC LIMIT ?`,
  )
    .bind(...binds, limit + 1)
    .all<OrderRow & { summary: string; photo: string; pieces: number }>();
  const page = results.slice(0, limit);
  return {
    orders: page.map((r) => ({ ...toOrder(r), summary: r.summary, photo: r.photo, pieces: r.pieces })),
    next: results.length > limit ? page[page.length - 1].number : null,
  };
}

const amounts = z.object({
  shipping: z.number().int().min(0).max(100_000).nullable().optional(),
  discount: z.number().int().min(0).max(1_000_000).optional(),
  prices: z.array(z.object({ itemId: z.number().int(), price: z.number().int().positive("The price must be more than zero.").max(10_000_000) })).max(20).optional(),
});

export async function setAmounts(env: Env, ref: string, input: unknown, actor: Actor) {
  const order = await getOrder(env, ref);
  if (order.status === "cancelled") throw new ShopError(409, "This order is cancelled.");
  const data = parse(amounts, input);
  const statements = [];
  const said: string[] = [];
  for (const { itemId, price } of data.prices ?? []) {
    const item = order.items.find((i) => i.id === itemId);
    if (!item) throw new ShopError(404, "That saree isn't on this order.");
    if (item.price === price) continue;
    statements.push(env.DB.prepare("UPDATE order_items SET price = ? WHERE id = ? AND order_id = ?").bind(price, itemId, order.id));
    said.push(`${item.name} ${rupees(price)}`);
  }
  if (data.shipping !== undefined && data.shipping !== order.shipping) {
    statements.push(env.DB.prepare("UPDATE orders SET shipping = ? WHERE id = ?").bind(data.shipping, order.id));
    said.push(data.shipping == null ? "shipping not decided" : `shipping ${rupees(data.shipping)}`);
  }
  if (data.discount !== undefined && data.discount !== order.discount) {
    statements.push(env.DB.prepare("UPDATE orders SET discount = ? WHERE id = ?").bind(data.discount, order.id));
    said.push(`discount ${rupees(data.discount)}`);
  }
  if (statements.length) await env.DB.batch([...statements, touch(env, order.id), event(env, order.id, actor, `Set ${said.join(", ")}`)]);
  return getOrder(env, order.id);
}

const payment = z.object({
  amount: z.number().int().refine((n) => n !== 0, "Enter the amount.").refine((n) => Math.abs(n) <= 10_000_000, "That amount is too large."),
  method: z.enum(METHODS),
  reference: text(100).default(""),
  /** The dashboard sends the amount already paid that it was showing, so two people can't record the same payment twice. */
  paidBefore: z.number().int().optional(),
});

export async function recordPayment(env: Env, ref: string, input: unknown, actor: Actor) {
  const order = await getOrder(env, ref);
  const data = parse(payment, input);
  if (order.status === "cancelled" && data.amount > 0) throw new ShopError(409, "This order is cancelled, so it can only take a refund.");
  if (order.total == null) throw new ShopError(409, "Set a price for every saree on this order first.", "price_needed");
  if (data.amount < 0 && -data.amount > order.paid) throw new ShopError(400, `Only ${rupees(order.paid)} has been paid, so you can't refund more than that.`);
  if (data.amount > 0 && data.amount > order.due!) {
    throw new ShopError(400, order.due! <= 0 ? "This order is already fully paid." : `Only ${rupees(order.due!)} is still due.`, "too_much");
  }
  const before = data.paidBefore ?? order.paid;
  const [done] = await env.DB.batch([
    // Written only if nothing else was recorded in between.
    env.DB.prepare(
      `INSERT INTO payments (order_id, amount, method, reference, received_at, recorded_by)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE order_id = ?1) = ?7`,
    ).bind(order.id, data.amount, data.method, data.reference, now(), actor.label, before),
  ]);
  if (!done.meta.changes) throw new ShopError(409, "Someone else just recorded a payment on this order. Check it before adding another.", "changed");

  const how = `${data.method === "upi" ? "UPI" : data.method}${data.reference ? `, ref ${data.reference}` : ""}`;
  const paidInFull = data.amount > 0 && data.amount === order.due;
  await env.DB.batch([
    event(env, order.id, actor, data.amount > 0 ? `Recorded ${rupees(data.amount)} received (${how})` : `Recorded ${rupees(-data.amount)} refunded (${how})`),
    ...(paidInFull ? [env.DB.prepare("UPDATE orders SET status = 'confirmed' WHERE id = ? AND status = 'new'").bind(order.id)] : []),
    touch(env, order.id),
  ]);
  return getOrder(env, order.id);
}

/** For a payment recorded by mistake. The order's history keeps both entries. */
export async function undoPayment(env: Env, ref: string, paymentId: number | null, actor: Actor) {
  const order = await getOrder(env, ref);
  const p = paymentId == null ? order.payments.at(-1) : order.payments.find((x) => x.id === paymentId);
  if (!p) throw new ShopError(404, paymentId == null ? "No payment has been recorded on this order." : "That payment isn't on this order any more.", "not_found");
  const done = await env.DB.prepare("DELETE FROM payments WHERE id = ?1 AND order_id = ?2 AND (SELECT SUM(amount) FROM payments WHERE order_id = ?2) - amount >= 0").bind(p.id, order.id).run();
  if (!done.meta.changes) throw new ShopError(409, "A refund was recorded after this payment. Take the refund back first.");
  await env.DB.batch([event(env, order.id, actor, `Took back ${p.amount < 0 ? "the refund of " : ""}${rupees(Math.abs(p.amount))} (recorded by mistake)`), touch(env, order.id)]);
  return getOrder(env, order.id);
}

const statusChange = z.object({
  status: z.enum(STATUSES),
  courier: text(60).optional(),
  /** A number, a link, or the courier's whole message. */
  tracking: text(600).optional(),
  allowUnpaid: z.boolean().default(false),
});

export async function setStatus(env: Env, ref: string, input: unknown, actor: Actor) {
  const order = await getOrder(env, ref);
  const data = parse(statusChange, input);
  if (order.status === "cancelled") throw new ShopError(409, "This order is cancelled. Add a new order instead.");

  if (data.status === "cancelled") {
    if (order.status === "delivered") throw new ShopError(409, "A delivered order can't be cancelled.");
    await env.DB.batch([
      // Put back only what this order took. `held` goes to 0 here, so doing it twice changes nothing.
      env.DB.prepare(
        `UPDATE sarees SET updated_at = ?2, stock = stock + (SELECT SUM(qty) FROM order_items WHERE order_id = ?1 AND slug = sarees.slug AND held = 1)
         WHERE stock IS NOT NULL AND slug IN (SELECT slug FROM order_items WHERE order_id = ?1 AND held = 1)`,
      ).bind(order.id, now()),
      env.DB.prepare("UPDATE order_items SET held = 0 WHERE order_id = ?").bind(order.id),
      env.DB.prepare("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now(), order.id),
      event(env, order.id, actor, "Cancelled the order and put the stock back"),
    ]);
    return getOrder(env, order.id);
  }

  if ((data.status === "shipped" || data.status === "delivered") && order.payment !== "paid" && !data.allowUnpaid && !(order.status === "shipped" && data.status === "shipped")) {
    throw new ShopError(409, order.total == null ? "This order has no final price yet." : `${rupees(order.due!)} is still due on this order.`, "unpaid");
  }
  const parcel = data.tracking === undefined ? null : readTracking(data.tracking, data.courier ?? order.courier);
  const courier = parcel?.courier ?? data.courier ?? order.courier;
  const by = courier ? ` with ${courier}${(parcel?.tracking ?? order.tracking) ? ` (${parcel?.tracking ?? order.tracking})` : ""}` : "";
  await env.DB.batch([
    env.DB.prepare("UPDATE orders SET status = ?1, courier = ?2, tracking = COALESCE(?3, tracking), tracking_url = COALESCE(?4, tracking_url), updated_at = ?5 WHERE id = ?6 AND status <> 'cancelled'")
      .bind(data.status, courier.slice(0, 60), parcel?.tracking ?? null, parcel?.url ?? null, now(), order.id),
    event(env, order.id, actor, data.status !== "shipped" ? `Marked ${data.status}` : order.status === "shipped" ? `Changed the tracking${by}` : `Marked shipped${by}`),
  ]);
  return getOrder(env, order.id);
}

const customerChanges = staffOrder.pick({ name: true, phone: true, email: true, address: true, city: true, state: true, pincode: true });

export async function updateCustomer(env: Env, ref: string, input: unknown, actor: Actor) {
  const order = await getOrder(env, ref);
  const c = parse(customerChanges, input);
  await env.DB.batch([
    env.DB.prepare("UPDATE orders SET customer_name = ?, phone = ?, email = ?, address = ?, city = ?, state = ?, pincode = ?, updated_at = ? WHERE id = ?")
      .bind(c.name, c.phone, c.email, c.address, c.city, c.state, c.pincode, now(), order.id),
    event(env, order.id, actor, "Changed the customer's details"),
  ]);
  return getOrder(env, order.id);
}

export async function addNote(env: Env, ref: string, input: unknown, actor: Actor) {
  const order = await getOrder(env, ref);
  const { note } = parse(z.object({ note: text(600).min(1, "Write a note first.") }), input);
  await event(env, order.id, actor, `Note: ${note}`).run();
  return getOrder(env, order.id);
}

/**
 * WhatsApp messages for one order, ready to send. `link` is the customer's private order page:
 * the dashboard includes it, chat leaves it out.
 */
export async function orderMessages(env: Env, o: Order, link = true) {
  const { payDetails } = await getSettings(env);
  const hello = `Namaste ${o.customer.name.split(" ")[0]}!`;
  const page = link ? ["", `Your order: ${env.PUBLIC_URL}/order/?id=${o.id}`] : [];
  const t = o.trackingLink;
  const say = {
    ask: o.due != null && o.due > 0 && [
      `${hello} Thank you for your SAAJ order ${o.number}.`, "",
      ...o.items.map((i, n) => `${n + 1}. ${i.name}${i.colour ? ` (${i.colour})` : ""} × ${i.qty}: ${rupees(i.price! * i.qty)}`),
      o.shipping != null && `Shipping: ${o.shipping === 0 ? "free" : rupees(o.shipping)}`, o.discount > 0 && `Discount: − ${rupees(o.discount)}`, `Total: ${rupees(o.total!)}`,
      ...(o.paid > 0 ? [`Already paid: ${rupees(o.paid)}`, `Still to pay: ${rupees(o.due)}`] : []), ...(payDetails ? ["", payDetails] : []), ...page,
    ],
    paid: o.paid > 0 && [`${hello} We've received ${rupees(o.paid)} for your SAAJ order ${o.number}. Thank you!`, o.due! > 0 ? `${rupees(o.due!)} is still to pay.` : o.status === "new" || o.status === "confirmed" ? "We'll send you the tracking link as soon as it's packed." : null, ...page],
    sent: (o.status === "shipped" || o.status === "delivered") && [
      `${hello} Your SAAJ order ${o.number} is on its way${o.courier ? ` with ${o.courier}` : ""}.`, o.tracking !== "" && `Tracking number: ${o.tracking}`, t && `${t.exact ? "Track it here" : "Enter the number here"}: ${t.url}`, ...page,
    ],
    delivered: o.status === "delivered" && [`${hello} Your SAAJ order ${o.number} has been delivered. We hope you love it! We'd be so happy to see a photo of you wearing it.`],
  };
  return Object.fromEntries(Object.entries(say).filter(([, l]) => l).map(([k, l]) => [k, (l as unknown[]).filter((x) => typeof x === "string").join("\n")])) as Partial<Record<keyof typeof say, string>>;
}

/** Staff say a name more often than a number. Finds the one order they mean, or says which ones match. */
export async function findOrder(env: Env, ref: string, queue: Queue, what: string) {
  const said = ref.trim();
  if (/^(?:SAAJ-?)?\d{4,9}$/i.test(said)) return getOrder(env, said);
  const digits = said.replace(/\D/g, "").slice(-10);
  const { orders } = await listOrders(env, { queue, search: said, limit: 100 });
  const match = orders.filter((o) => (queue !== "all" || o.status !== "cancelled") && (o.customer.name.toLowerCase().includes(said.toLowerCase()) || (digits.length >= 6 && o.customer.phone.includes(digits))));
  if (match.length === 1) return getOrder(env, match[0].id);
  if (!match.length) throw new ShopError(404, `No order ${what ? `${what} ` : ""}found for "${said}".`, "not_found");
  throw new ShopError(409, `${match.length} orders match "${said}": ${match.slice(0, 6).map((o) => `${o.number} (${o.customer.name}, ${o.customer.city || "no city"}, ${o.total == null ? "no price yet" : rupees(o.total)}, ${o.createdAt.slice(0, 10)})`).join("; ")}. Ask which one.`, "which");
}

/** What the customer sees on their private order link. No address or phone, because links get forwarded. */
export async function customerOrder(env: Env, id: string) {
  if (id.length < 20) throw new ShopError(404, "We couldn't find that order.", "not_found");
  const order = await getOrder(env, id);
  const { paymentNote } = await getSettings(env);
  return {
    number: order.number, status: order.status, createdAt: order.createdAt, firstName: order.customer.name.split(" ")[0], city: order.customer.city,
    items: order.items.map(({ slug, name, colour, photo, qty, price }) => ({ slug, name, colour, photo, qty, price })),
    itemsTotal: order.itemsTotal, shipping: order.shipping, discount: order.discount, total: order.total, paid: order.paid, due: order.due, payment: order.payment,
    courier: order.courier, tracking: order.tracking, trackingLink: order.trackingLink, paymentNote,
  };
}

/* ----------------------------------------------------------- summary, settings, list */

/** The first moment of this month in India, as a UTC time. */
export function indiaMonthStart(date = new Date()) {
  const india = new Date(date.getTime() + 330 * 60_000);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), 1) - 330 * 60_000).toISOString();
}

export async function summary(env: Env) {
  const counts = await env.DB.prepare(
    `SELECT ${(["new", "collect", "ship", "shipped"] as const).map((q) => `COALESCE(SUM(${QUEUE_SQL[q]}), 0) AS "${q}"`).join(", ")},
       COALESCE(SUM(CASE WHEN ${QUEUE_SQL.collect} AND t.items_total IS NOT NULL THEN ${TOTAL} - t.paid ELSE 0 END), 0) AS due,
       COALESCE(SUM(o.status = 'cancelled' AND t.paid > 0), 0) AS refunds,
       COALESCE(SUM(o.status <> 'cancelled' AND o.created_at >= ?1), 0) AS month_orders
     FROM orders o JOIN order_totals t ON t.order_id = o.id`,
  )
    .bind(indiaMonthStart())
    .first<{ new: number; collect: number; ship: number; shipped: number; due: number; refunds: number; month_orders: number }>();
  // The last seven days in India, today last. Refunds count as money out.
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() + 330 * 60_000 - (6 - i) * 86_400_000).toISOString().slice(0, 10));
  const [received, low, byDay] = await env.DB.batch([
    env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE received_at >= ?").bind(indiaMonthStart()),
    env.DB.prepare("SELECT slug, name, stock FROM sarees WHERE hidden = 0 AND stock IS NOT NULL AND stock <= 1 ORDER BY stock, name LIMIT 20"),
    env.DB.prepare("SELECT date(received_at, '+330 minutes') AS day, SUM(amount) AS n FROM payments WHERE received_at >= ? GROUP BY day").bind(new Date(`${days[0]}T00:00:00+05:30`).toISOString()),
  ]);
  const got = new Map((byDay.results as { day: string; n: number }[]).map((r) => [r.day, r.n]));
  return {
    newOrders: counts!.new, toCollect: counts!.collect, toShip: counts!.ship, onTheWay: counts!.shipped,
    amountDue: counts!.due, refundsDue: counts!.refunds, ordersThisMonth: counts!.month_orders,
    receivedThisMonth: (received.results[0] as { n: number }).n,
    lowStock: low.results as { slug: string; name: string; stock: number }[],
    week: days.map((day) => ({ day, amount: got.get(day) ?? 0 })),
  };
}

export async function getSettings(env: Env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  const map = Object.fromEntries(results.map((r) => [r.key, r.value]));
  return { paymentNote: map.payment_note ?? "", payDetails: map.pay_details ?? "", ordersOpen: map.orders_open !== "0" };
}

export async function saveSettings(env: Env, input: unknown) {
  const data = parse(z.object({ paymentNote: text(600).optional(), payDetails: text(600).optional(), ordersOpen: z.boolean().optional() }), input);
  const save = (key: string, value: string) => env.DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2").bind(key, value);
  const statements = [
    ...(data.paymentNote !== undefined ? [save("payment_note", data.paymentNote)] : []),
    ...(data.payDetails !== undefined ? [save("pay_details", data.payDetails)] : []),
    ...(data.ordersOpen !== undefined ? [save("orders_open", data.ordersOpen ? "1" : "0")] : []),
  ];
  if (statements.length) await env.DB.batch(statements);
  return getSettings(env);
}
