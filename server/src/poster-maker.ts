/**
 * Finished posters for chat. The poster designer draws in a browser, so the shop opens its own /poster/ page in Cloudflare's
 * browser and lets it draw. The page puts the picture in the photo tray, where chat finds it.
 */
import { z } from "zod";
import { day, line, picture } from "./fields";
import { parse, type Actor } from "./shop";
import { listTray, trayLink } from "./tray";
import { ShopError } from "./util";

export const LOOKS = ["parrots", "peacock", "gold", "marigold", "zari", "stall", "photo"] as const;
export const GROUNDS = ["sun", "mint", "blush", "coral", "sky"] as const;
export const SHAPES = ["post", "story", "square", "print"] as const;

export const posterPlan = z.object({
  kind: z.enum(["event", "new", "offer"]), title: line(60).min(1, "Write the poster's headline."), line: line(90).default(""), highlight: line(24).default(""), place: line(90).default(""), timing: line(50).default(""),
  startsOn: day.default(""), endsOn: day.default(""), look: z.enum(LOOKS).optional(), ground: z.enum(GROUNDS).optional(), shape: z.enum(SHAPES).default("post"), photo: picture.default(""),
  code: z.enum(["site", "instagram", "whatsapp", "none"]).default("site"), /** Keeps the corner of the popup's close button free. */ forPopup: z.boolean().default(false),
});

type WithStandIn = Env & { BROWSER_STANDIN?: string };

/** Returns the poster's place in the tray, or null when it can't be drawn right now (the free minutes of the day are used up). */
export async function drawnPoster(env: WithStandIn, me: Actor, input: unknown) {
  const plan = parse(posterPlan, input);
  if (plan.look === "photo" && !plan.photo) throw new ShopError(400, "Say which photo goes on the poster.");
  const { link, token } = await trayLink(env, me, plan);
  const url = `${env.PUBLIC_URL}/poster/?t=${token}`;
  try {
    // "content" and "screenshot" wait for the page. "scrape" doesn't.
    const res = env.BROWSER_STANDIN
      ? await fetch(`${env.BROWSER_STANDIN}?url=${encodeURIComponent(url)}`)
      : await env.BROWSER.quickAction("content", { url, waitForSelector: { selector: "[data-poster=done], [data-poster=failed]", timeout: 40_000 }, viewport: { width: 1200, height: 900 }, gotoOptions: { waitUntil: "domcontentloaded", timeout: 30_000 }, cacheTTL: 0 });
    const said = await res.text();
    // The page writes on itself what went wrong. Without that, nobody would ever know.
    if (!res.ok || said.includes("poster-problem")) throw new Error(`${res.status} ${/poster-problem.{0,300}/.exec(said)?.[0] ?? said.slice(0, 300)}`);
  } catch (e) {
    console.error(JSON.stringify({ at: "poster", error: String(e).slice(0, 300) }));
  }
  return (await listTray(env, me, { link, used: true }))[0] ?? null;
}
