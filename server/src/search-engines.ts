/**
 * Tells search engines when sarees change. Bing, and the assistants that use Bing, learn of a new saree within
 * the hour (indexnow.org). Google doesn't take such notices: it reads the sitemap and its own schedule.
 */
import { listSarees } from "./shop";
import { now } from "./util";

/** Not a secret: it must be readable at this address to show the notice comes from the shop itself. */
export const KEY = "1e615b8bb4fdb7356bd1657d16f1b17b";
export const KEY_FILE = `/${KEY}.txt`;

export async function tellSearchEngines(env: Env) {
  if (!env.PUBLIC_URL.startsWith("https://")) return;
  const last = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'searched_at'").first<{ value: string }>())?.value ?? "";
  const changed = (await listSarees(env, { onlyVisible: true })).filter((s) => s.updatedAt > last).slice(0, 100);
  if (!changed.length) return;
  const stamp = now();
  const urlList = [`${env.PUBLIC_URL}/`, `${env.PUBLIC_URL}/shop/`, ...changed.map((s) => `${env.PUBLIC_URL}/products/${s.slug}/`)];
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ host: new URL(env.PUBLIC_URL).hostname, key: KEY, keyLocation: `${env.PUBLIC_URL}${KEY_FILE}`, urlList }),
  }).catch(() => null);
  if (res?.ok) await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('searched_at', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(stamp).run();
  else console.error(JSON.stringify({ at: "indexnow", status: res?.status ?? "no answer" }));
}
