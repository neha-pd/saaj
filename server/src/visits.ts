/**
 * How many people visit, where they come from and which sarees they look at.
 *
 * Only totals per day are kept: no cookies, no addresses, nothing about a person. The browser remembers for
 * the length of one visit what it already counted. The team's own visits aren't counted.
 */
import { z } from "zod";
import { parse } from "./shop";

export const SOURCES = ["instagram", "google", "whatsapp", "facebook", "email", "other", "direct"] as const;
const LABELS: Record<(typeof SOURCES)[number], string> = { instagram: "Instagram", google: "Google", whatsapp: "WhatsApp", facebook: "Facebook", email: "Your emails", other: "Other websites", direct: "Typed the address or a shared link" };

const indiaDay = (daysAgo = 0) => new Date(Date.now() + 19_800_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit/i;

const seen = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("visit"), from: z.enum(SOURCES) }),
  z.object({ kind: z.enum(["view", "bag"]), slug: z.string().max(80) }),
]);

export async function countSeen(env: Env, request: Request, input: unknown) {
  const d = parse(seen, input);
  if (ROBOT.test(request.headers.get("user-agent") ?? "")) return;
  const { success } = await env.VISIT_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "local" });
  if (!success) return;
  const add = "ON CONFLICT (day, kind, key) DO UPDATE SET count = count + 1";
  if (d.kind === "visit") await env.DB.prepare(`INSERT INTO visits (day, kind, key, count) VALUES (?, 'visit', ?, 1) ${add}`).bind(indiaDay(), d.from).run();
  // Only for sarees that are really on the site, so nobody can fill the table with made-up names.
  else await env.DB.prepare(`INSERT INTO visits (day, kind, key, count) SELECT ?, ?, slug, 1 FROM sarees WHERE slug = ? AND hidden = 0 ${add}`).bind(indiaDay(), d.kind, d.slug).run();
}

export async function visitReport(env: Env, days: 7 | 30) {
  const from = indiaDay(days - 1);
  const before = indiaDay(days * 2 - 1);
  // Order times are kept in UTC, so the first day starts at India's midnight.
  const start = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
  const [totals, sources, sarees, orders, daily] = await env.DB.batch([
    env.DB.prepare("SELECT kind, SUM(CASE WHEN day >= ?1 THEN count ELSE 0 END) AS n, SUM(CASE WHEN day < ?1 THEN count ELSE 0 END) AS earlier FROM visits WHERE day >= ?2 GROUP BY kind").bind(from, before),
    env.DB.prepare("SELECT key, SUM(count) AS n FROM visits WHERE kind = 'visit' AND day >= ? GROUP BY key ORDER BY n DESC").bind(from),
    env.DB.prepare(
      `SELECT s.slug, s.name, json_extract(s.photos, '$[0].src') AS photo, COALESCE(v.views, 0) AS views, COALESCE(v.bags, 0) AS bags,
         (SELECT COALESCE(SUM(i.qty), 0) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.slug = s.slug AND o.status <> 'cancelled' AND o.created_at >= ?2) AS ordered
       FROM sarees s JOIN (SELECT key, SUM(CASE WHEN kind = 'view' THEN count END) AS views, SUM(CASE WHEN kind = 'bag' THEN count END) AS bags FROM visits WHERE kind <> 'visit' AND day >= ?1 GROUP BY key) v ON v.key = s.slug
       ORDER BY views DESC, bags DESC LIMIT 12`,
    ).bind(from, start(from)),
    env.DB.prepare("SELECT SUM(created_at >= ?1) AS n, SUM(created_at < ?1) AS earlier FROM orders WHERE status <> 'cancelled' AND source = 'website' AND created_at >= ?2").bind(start(from), start(before)),
    env.DB.prepare("SELECT day, SUM(count) AS n FROM visits WHERE kind = 'visit' AND day >= ? GROUP BY day").bind(from),
  ]);
  const perDay = new Map((daily.results as { day: string; n: number }[]).map((r) => [r.day, r.n]));
  const total = (kind: string) => {
    const r = (totals.results as { kind: string; n: number; earlier: number }[]).find((t) => t.kind === kind);
    return { now: r?.n ?? 0, before: r?.earlier ?? 0 };
  };
  const o = orders.results[0] as { n: number | null; earlier: number | null };
  return {
    days,
    daily: Array.from({ length: days }, (_, i) => indiaDay(days - 1 - i)).map((day) => ({ day, visits: perDay.get(day) ?? 0 })),
    visits: total("visit"), views: total("view"), bags: total("bag"), orders: { now: o.n ?? 0, before: o.earlier ?? 0 },
    sources: (sources.results as { key: (typeof SOURCES)[number]; n: number }[]).map((s) => ({ from: LABELS[s.key], visits: s.n })),
    sarees: sarees.results as { slug: string; name: string; photo: string | null; views: number; bags: number; ordered: number }[],
  };
}
