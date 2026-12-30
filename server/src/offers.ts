/**
 * Offers and vouchers: codes that take money off an order, and what each one brought in.
 *
 * An offer is one code for many people. A voucher works once: made for one customer, or as a set to hand out.
 * The results are counted from real orders. A cancelled order gives its voucher back.
 */
import { z } from "zod";
import { listCustomers } from "./customers";
import { GROUPS, day, phoneField } from "./fields";
import { parse } from "./shop";
import { ShopError, indiaDay, now, rupees } from "./util";

type Row = {
  code: string; title: string; percent: number | null; amount: number | null; min_total: number; audience: string; starts_on: string; ends_on: string; active: number;
  max_uses: number | null; per_person: number | null; max_discount: number | null; on_site: number; phone: string; batch: string; created_at: string; used: number;
};

const toOffer = (r: Row) => {
  const over = r.ends_on !== "" && r.ends_on < indiaDay();
  const later = r.starts_on !== "" && r.starts_on > indiaDay();
  const usedUp = r.max_uses != null && r.used >= r.max_uses;
  return {
    code: r.code, title: r.title, percent: r.percent, amount: r.amount, minTotal: r.min_total, audience: r.audience, startsOn: r.starts_on, endsOn: r.ends_on, active: r.active === 1, over, used: r.used,
    maxUses: r.max_uses, perPerson: r.per_person, maxDiscount: r.max_discount, onSite: r.on_site === 1, phone: r.phone, batch: r.batch,
    state: usedUp ? "used up" : over ? "ended" : r.active !== 1 ? "off" : later ? "starts later" : "on",
  };
};
export type Offer = ReturnType<typeof toOffer>;

const USED = "(SELECT COUNT(*) FROM orders o WHERE o.offer_code = f.code AND o.status <> 'cancelled')";

export async function listOffers(env: Env) {
  const { results } = await env.DB.prepare(`SELECT f.*, ${USED} AS used FROM offers f ORDER BY f.active DESC, f.created_at DESC, f.code`).all<Row>();
  return results.map(toOffer);
}

const getOffer = async (env: Env, code: string) => {
  const row = await env.DB.prepare(`SELECT f.*, ${USED} AS used FROM offers f WHERE code = ?`).bind(code).first<Row>();
  return row && toOffer(row);
};

/* ------------------------------------------------------------ made by the team */

const count = z.number().int("Use a whole number.").min(1, "Use 1 or more.").max(100_000).nullable();
const phoneOrNone = z.union([z.literal(""), phoneField]);
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers for the code.");
const worth = {
  title: z.string().trim().min(3, "Say what the offer is.").max(80),
  percent: z.number().int().min(1).max(90, "At most 90%.").nullable(), amount: z.number().int().positive().max(100_000).nullable(),
  minTotal: z.number().int().min(0).max(1_000_000), maxDiscount: z.number().int().positive().max(100_000).nullable(), startsOn: day, endsOn: day,
};
const offerFields = z
  .object({ code, ...worth, audience: z.enum(["everyone", "first", "second", "regular"]), active: z.boolean(), maxUses: count, perPerson: count, onSite: z.boolean(), phone: phoneOrNone })
  .partial()
  .required({ code: true });

const checkWorth = (d: { percent: number | null; amount: number | null; startsOn: string; endsOn: string }) => {
  if ((d.percent == null) === (d.amount == null)) throw new ShopError(400, "Give either a percentage or an amount in rupees.");
  if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) throw new ShopError(400, "The last day is before the first day.");
};

/** Adds a code, or changes the one with the same name. What isn't sent stays as it was. */
export async function saveOffer(env: Env, input: unknown) {
  const change = Object.fromEntries(Object.entries(parse(offerFields, input)).filter(([, v]) => v !== undefined)) as z.infer<typeof offerFields>;
  const before = await getOffer(env, change.code);
  const d = {
    title: "", percent: null, amount: null, minTotal: 0, maxDiscount: null, startsOn: "", endsOn: "", audience: "everyone", active: true, maxUses: null, perPerson: null, phone: "",
    ...before,
    // A code only one person can use, or that runs out, isn't something to show every visitor.
    ...(!before && { onSite: !change.phone && change.maxUses == null }),
    // Changing "10%" to "₹200" replaces it, without having to say that the 10% goes.
    ...(change.percent != null && change.amount === undefined && { amount: null }), ...(change.amount != null && change.percent === undefined && { percent: null }),
    ...change,
  } as Offer;
  if (!d.title) throw new ShopError(400, "Say what the offer is.");
  checkWorth(d);
  await env.DB.prepare(
    `INSERT INTO offers (code, title, percent, amount, min_total, audience, starts_on, ends_on, active, max_uses, per_person, max_discount, on_site, phone, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
     ON CONFLICT (code) DO UPDATE SET title = ?2, percent = ?3, amount = ?4, min_total = ?5, audience = ?6, starts_on = ?7, ends_on = ?8, active = ?9, max_uses = ?10, per_person = ?11, max_discount = ?12, on_site = ?13, phone = ?14`,
  ).bind(d.code, d.title, d.percent, d.amount, d.minTotal, d.audience, d.startsOn, d.endsOn, Number(d.active), d.maxUses, d.perPerson, d.maxDiscount, Number(d.onSite), d.phone, now()).run();
  return listOffers(env);
}

export async function deleteOffer(env: Env, name: string) {
  await env.DB.prepare("DELETE FROM offers WHERE code = ?").bind(name).run();
  return listOffers(env);
}

/** Letters and numbers nobody mixes up when reading them out: no 0/O, 1/I/L, 5/S, 8/B. */
const CLEAR = "234679ACDEFGHJKMNPQRTUVWXYZ";
const tail = (n: number) => {
  let out = "";
  // Bytes above the last full round are thrown away, so every letter is equally likely.
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 243 && out.length < n) out += CLEAR[b % 27];
  return out;
};

const MOST = 200;
const voucherSet = z.object({
  name: z.string().trim().min(2, "Give the vouchers a name, such as Ponda stall.").max(60),
  percent: worth.percent.default(null), amount: worth.amount.default(null), minTotal: worth.minTotal.default(0), maxDiscount: worth.maxDiscount.default(null), startsOn: day.default(""), endsOn: day.default(""),
  title: worth.title.optional(),
  /** Start of every code, so staff see at once where it came from. */
  prefix: z.union([z.literal(""), z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "Use 2 to 8 letters for the start of the codes.")]).default(""),
  count: z.number().int().min(1).max(MOST, `At most ${MOST} at a time.`).default(1),
  /** One voucher each for these people, instead of loose ones. */
  phones: z.array(phoneField).max(MOST).default([]),
  group: z.enum(GROUPS).optional(),
});

/** Makes vouchers that each work once: a number of loose ones, or one for each person. */
export async function makeVouchers(env: Env, input: unknown) {
  const d = parse(voucherSet, input);
  checkWorth(d);
  let people: { name: string; phone: string; wantsOffers: boolean }[] = [];
  if (d.group) people = (await listCustomers(env, { group: d.group })).customers.filter((c) => c.phone).slice(0, MOST);
  else if (d.phones.length) {
    const known = new Map((await listCustomers(env)).customers.map((c) => [c.phone, c]));
    people = [...new Set(d.phones)].map((phone) => ({ phone, name: known.get(phone)?.name ?? "", wantsOffers: known.get(phone)?.wantsOffers ?? false }));
  }
  if (d.group && !people.length) throw new ShopError(409, "Nobody in this group has a mobile number yet.");
  const title = d.title ?? `${d.percent != null ? `${d.percent}% off` : `${rupees(d.amount!)} off`}${d.minTotal > 0 ? ` on ${rupees(d.minTotal)} or more` : ""}`;
  // A second set with the same name gets a number, so their results stay apart.
  const taken = new Set((await env.DB.prepare("SELECT DISTINCT batch FROM offers WHERE batch <> ''").all<{ batch: string }>()).results.map((r) => r.batch.toLowerCase()));
  let set = d.name;
  for (let n = 2; taken.has(set.toLowerCase()); n++) set = `${d.name} ${n}`;
  const start = d.prefix || d.name.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5) || "SAAJ";
  const codes = Array.from({ length: people.length || d.count }, () => start + tail(6));
  // One statement for the whole set. A code that already exists stops it, and nothing is made.
  await env.DB.prepare(
    `INSERT INTO offers (code, title, percent, amount, min_total, max_discount, audience, starts_on, ends_on, active, max_uses, per_person, on_site, phone, batch, created_at)
     SELECT json_extract(value, '$[0]'), ?2, ?3, ?4, ?5, ?6, 'everyone', ?7, ?8, 1, 1, 1, 0, json_extract(value, '$[1]'), ?9, ?10 FROM json_each(?1)`,
  ).bind(JSON.stringify(codes.map((c, i) => [c, people[i]?.phone ?? ""])), title, d.percent, d.amount, d.minTotal, d.maxDiscount, d.startsOn, d.endsOn, set, now()).run();
  return { set, title, endsOn: d.endsOn, vouchers: codes.map((c, i) => ({ code: c, link: voucherLink(env, c), ...(people[i] && people[i]) })) };
}

/** Opens the shop with the code already filled in. */
export const voucherLink = (env: Env, name: string) => `${env.PUBLIC_URL}/?code=${name}`;

/** Switches a whole set on or off, or deletes the ones nobody used. */
export async function changeSet(env: Env, input: unknown) {
  const d = parse(z.object({ set: z.string().trim().min(1).max(80), active: z.boolean().optional(), deleteUnused: z.boolean().default(false) }), input);
  const where = "WHERE batch = ?1 COLLATE NOCASE AND batch <> ''";
  const done = d.deleteUnused
    ? await env.DB.prepare(`DELETE FROM offers ${where} AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.offer_code = offers.code)`).bind(d.set).run()
    : await env.DB.prepare(`UPDATE offers SET active = ?2 ${where}`).bind(d.set, Number(d.active ?? true)).run();
  if (!done.meta.changes) throw new ShopError(404, d.deleteUnused ? "Every voucher in this set has been used, or there is no such set." : `No set called "${d.set}".`, "not_found");
  return listOffers(env);
}

/* ------------------------------------------------------- used by the customers */

/** "first" is for someone's first order, "second" for their second, "regular" from the fourth on. */
const fits = (audience: string, past: number) => audience === "everyone" || (audience === "first" && past === 0) || (audience === "second" && past === 1) || (audience === "regular" && past >= 3);
const shown = ({ code: name, title, minTotal, endsOn }: Offer) => ({ code: name, title, minTotal, endsOn });

/** Offers worth showing to every visitor. The ones for returning customers stay in their account, vouchers with their owner. */
export const publicOffers = async (env: Env) =>
  (await listOffers(env)).filter((o) => o.state === "on" && o.onSite && !o.phone && !o.batch && (o.audience === "everyone" || o.audience === "first")).slice(0, 3).map(shown);

/** What a signed-in customer sees in their account: offers that fit them, and vouchers made for them. */
export async function offersFor(env: Env, me: { phone: string | null }, past: number) {
  return (await listOffers(env)).filter((o) => o.state === "on" && (o.phone ? o.phone === me.phone : o.onSite && !o.batch && fits(o.audience, past))).map(shown);
}

const refuse = (message: string) => new ShopError(400, message, "bad_offer");
const niceDay = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** Works out the discount, or says plainly why the code can't be used. */
export async function useOffer(env: Env, typed: string, itemsTotal: number | null, phone: string, customerId = "") {
  const name = typed.trim().toUpperCase().replace(/[\s-]/g, "");
  const offer = await getOffer(env, name);
  if (!offer) throw refuse("That code isn't valid any more.");
  if (offer.state === "used up") throw refuse(offer.maxUses === 1 ? "This voucher has already been used." : "This offer has been used up.");
  if (offer.state === "starts later") throw refuse(`This code works from ${niceDay(offer.startsOn)}.`);
  if (offer.state !== "on") throw refuse("That code isn't valid any more.");
  if (itemsTotal == null) throw refuse("This code can be used once every saree in your bag has a price.");
  if (itemsTotal < offer.minTotal) throw refuse(`This code is for orders of ${rupees(offer.minTotal)} or more.`);
  const who = phone || customerId;
  if (!who && (offer.phone || offer.perPerson != null || offer.audience !== "everyone")) return { code: name, title: offer.title, discount: 0, needsPhone: true };
  if (offer.phone && offer.phone !== phone) throw refuse("This voucher is for another mobile number. Use the number it was sent to.");
  if (offer.perPerson != null || offer.audience !== "everyone") {
    const past = (await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(offer_code = ?3), 0) AS same FROM orders WHERE (phone = ?1 OR customer_id = ?2) AND status <> 'cancelled'").bind(phone, customerId, name).first<{ n: number; same: number }>())!;
    if (offer.perPerson != null && past.same >= offer.perPerson) throw refuse(offer.perPerson === 1 ? "You've already used this code." : `You've already used this code ${past.same} times.`);
    if (!fits(offer.audience, past.n)) throw refuse(offer.audience === "first" ? "This code is for a first order." : offer.audience === "second" ? "This code is for a second order." : "This code is for our regular customers.");
  }
  const off = offer.percent != null ? Math.min(Math.round((itemsTotal * offer.percent) / 100), offer.maxDiscount ?? Infinity) : offer.amount!;
  return { code: name, title: offer.title, discount: Math.min(itemsTotal, off), needsPhone: false };
}

/** Only for codes that exist, so nobody can fill the table with made-up ones. */
const tally = (env: Env, name: string, kind: "open" | "try" | "refused") =>
  env.DB.prepare("INSERT INTO offer_days (day, code, kind, count) SELECT ?1, code, ?3, 1 FROM offers WHERE code = ?2 ON CONFLICT (day, code, kind) DO UPDATE SET count = count + 1").bind(indiaDay(), name.trim().toUpperCase().replace(/[\s-]/g, ""), kind).run();

/** The bag asks this before the order is placed. */
export async function checkOffer(env: Env, input: unknown, customerId = "") {
  const d = parse(z.object({ code: z.string().max(30), itemsTotal: z.number().int().nullable(), phone: z.string().max(20).default("") }), input);
  try {
    const found = await useOffer(env, d.code, d.itemsTotal, phoneField.safeParse(d.phone).data ?? "", customerId);
    if (!found.needsPhone) await tally(env, d.code, "try");
    return found;
  } catch (e) {
    if (e instanceof ShopError) await tally(env, d.code, "refused");
    throw e;
  }
}

/** Someone opened a voucher's link: says what it is worth, before there is anything in the bag. */
export async function lookAtOffer(env: Env, input: unknown) {
  const name = parse(z.object({ code: z.string().max(30) }), input).code.trim().toUpperCase();
  const offer = await getOffer(env, name);
  if (offer) await tally(env, name, "open");
  if (!offer || offer.state !== "on") throw refuse(offer?.state === "used up" ? "This voucher has already been used." : offer?.state === "starts later" ? `This code works from ${niceDay(offer.startsOn)}.` : "This code isn't valid any more.");
  return shown(offer);
}

/* -------------------------------------------------------------------- results */

const SALE = "MAX(0, COALESCE(t.items_total, 0) + COALESCE(o.shipping, 0) - o.discount)";
const FROM = "FROM orders o JOIN order_totals t ON t.order_id = o.id WHERE o.offer_code <> '' AND o.status <> 'cancelled'";
/** Their first order that wasn't cancelled. */
const NEW = "NOT EXISTS (SELECT 1 FROM orders p WHERE p.customer_id = o.customer_id AND p.number < o.number AND p.status <> 'cancelled')";
type Sums = { used: number; sales: number; given: number; received: number; newCustomers: number; lastUsed: string | null };
const SUMS = `COUNT(*) AS used, COALESCE(SUM(${SALE}), 0) AS sales, COALESCE(SUM(o.discount), 0) AS given, COALESCE(SUM(t.paid), 0) AS received, COALESCE(SUM(${NEW}), 0) AS newCustomers, MAX(o.created_at) AS lastUsed`;

/**
 * What the codes brought in: orders, sales, money given away, new customers, and how many people opened or tried them.
 * `of`: one code or the name of a set. Empty = everything.
 */
export async function offerReport(env: Env, opts: { of?: string; days?: 30 | 90 } = {}) {
  const days = opts.days ?? 30;
  const of = opts.of?.trim() ?? "";
  const from = indiaDay(1 - days);
  const start = new Date(`${from}T00:00:00+05:30`).toISOString();
  const mine = "(?1 = '' OR o.offer_code = ?1 COLLATE NOCASE OR o.offer_code IN (SELECT code FROM offers WHERE batch = ?1 COLLATE NOCASE AND batch <> ''))";
  const [offers, totals, perCode, looks, perDay, orders, all] = await Promise.all([
    listOffers(env),
    env.DB.prepare(`SELECT ${SUMS} ${FROM} AND ${mine} AND o.created_at >= ?2`).bind(of, start).first<Sums>(),
    env.DB.prepare(`SELECT o.offer_code AS code, ${SUMS} ${FROM} AND ${mine} GROUP BY o.offer_code`).bind(of).all<Sums & { code: string }>(),
    env.DB.prepare("SELECT code, SUM(CASE WHEN kind = 'open' THEN count ELSE 0 END) AS opened, SUM(CASE WHEN kind = 'try' THEN count ELSE 0 END) AS tried, SUM(CASE WHEN kind = 'refused' THEN count ELSE 0 END) AS refused FROM offer_days GROUP BY code").all<{ code: string; opened: number; tried: number; refused: number }>(),
    env.DB.prepare(`SELECT date(o.created_at, '+330 minutes') AS day, COUNT(*) AS used, SUM(${SALE}) AS sales ${FROM} AND ${mine} AND o.created_at >= ?2 GROUP BY day`).bind(of, start).all<{ day: string; used: number; sales: number }>(),
    env.DB.prepare(`SELECT o.number, o.customer_name AS customer, o.created_at AS at, o.offer_code AS code, o.discount AS given, ${SALE} AS total, o.status ${FROM} AND ${mine} ORDER BY o.number DESC LIMIT 20`).bind(of).all<{ number: number; customer: string; at: string; code: string; given: number; total: number; status: string }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE status <> 'cancelled' AND created_at >= ?").bind(start).first<{ n: number }>(),
  ]);
  const picked = of ? offers.filter((o) => o.code === of.toUpperCase() || (o.batch !== "" && o.batch.toLowerCase() === of.toLowerCase())) : offers;
  if (of && !picked.length && !perCode.results.length) throw new ShopError(404, `No code or voucher set called "${of}".`, "not_found");
  const sums = new Map(perCode.results.map((r) => [r.code, r]));
  const seen = new Map(looks.results.map((r) => [r.code, r]));
  const none = { used: 0, sales: 0, given: 0, received: 0, newCustomers: 0, lastUsed: null };
  const codes = picked.map((o) => {
    const { opened = 0, tried = 0, refused = 0 } = seen.get(o.code) ?? {};
    const { used, sales, given, received, newCustomers, lastUsed } = sums.get(o.code) ?? none;
    return { ...o, used, sales, given, received, newCustomers, lastUsed, opened, tried, refused };
  });
  const byDay = new Map(perDay.results.map((r) => [r.day, r]));
  return {
    days,
    totals: { ...(totals ?? none), allOrders: all?.n ?? 0 },
    daily: Array.from({ length: days }, (_, i) => indiaDay(i + 1 - days)).map((d) => ({ day: d, used: byDay.get(d)?.used ?? 0, sales: byDay.get(d)?.sales ?? 0 })),
    codes,
    orders: orders.results.map((o) => ({ ...o, number: `SAAJ-${o.number}` })),
  };
}
export type OfferReport = Awaited<ReturnType<typeof offerReport>>;

/** For chat: a set of a hundred vouchers is one line, not a hundred. */
export function inShort(codes: OfferReport["codes"]) {
  const sets = new Map<string, OfferReport["codes"]>();
  for (const c of codes) if (c.batch) sets.set(c.batch, [...(sets.get(c.batch) ?? []), c]);
  const sum = (list: OfferReport["codes"], k: "used" | "sales" | "given" | "newCustomers" | "opened") => list.reduce((n, c) => n + c[k], 0);
  return {
    offers: codes.filter((c) => !c.batch),
    voucherSets: [...sets].map(([set, list]) => ({ set, title: list[0].title, endsOn: list[0].endsOn, vouchers: list.length, used: sum(list, "used"), left: list.filter((c) => c.state === "on").length, sales: sum(list, "sales"), given: sum(list, "given"), newCustomers: sum(list, "newCustomers"), linksOpened: sum(list, "opened") })),
  };
}
