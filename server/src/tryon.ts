/**
 * "See it on you": puts a saree on a person from two reference photos.
 *
 * Runs on Cloudflare's own AI, which gives every account 10,000 units a day for free. This model uses
 * about 150 for a preview, so the daily cap below keeps it free. Photos are used once and never saved.
 */
import { ShopError } from "./util";

const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const PER_DAY = { all: 60, customer: 3, staff: 25 };
const MAX = 1_500_000;

/** Kept on the server, so the tool can only ever do this one job. */
export const PROMPT = `Photorealistic full-length photograph. Dress the person from image 0 in the saree from image 1.
Person: keep the exact face, hair, skin tone, age and body shape of the person in image 0. Do not beautify, slim or lighten them.
Saree: copy the colour, weave, motifs, border and pallu of the saree in image 1 exactly. Classic Nivi drape with neat pleats, pallu over the left shoulder, hem touching the floor. Matching blouse with elbow sleeves and a closed round neckline, fully and modestly dressed.
Setting: plain warm cream wall, stone floor, soft window light from the left. Standing, relaxed, facing the camera, whole figure in the frame with space above the head.
One person only. No text, logo, border or collage. Correct hands.`;

type WithAi = Env & { AI?: Ai; AI_STANDIN?: string };
/** Only on the live shop, so a copy running on a computer never uses up the day's free previews. */
export const tryOnReady = (env: Env) => Boolean((env as WithAi).AI_STANDIN || ((env as WithAi).AI && env.PUBLIC_URL.startsWith("https://")));
const today = () => new Date().toISOString().slice(0, 10); // the free allowance starts again at 00:00 UTC

async function used(env: Env, who: string) {
  const { results } = await env.DB.prepare("SELECT who, count FROM usage WHERE day = ? AND who IN ('all', ?)").bind(today(), who).all<{ who: string; count: number }>();
  const of = (w: string) => results.find((r) => r.who === w)?.count ?? 0;
  return { all: of("all"), mine: of(who) };
}

export async function tryOnStatus(env: Env, who: string | null, kind: "customer" | "staff") {
  if (!tryOnReady(env)) return { ready: false, left: 0 };
  const u = await used(env, who ?? "-");
  return { ready: true, left: Math.max(0, Math.min(PER_DAY.all - u.all, PER_DAY[kind] - (who ? u.mine : 0))) };
}

async function photo(form: FormData, name: string) {
  const file = form.get(name) as unknown as File | string | null;
  if (!(file instanceof File)) throw new ShopError(400, "Choose both photos first.");
  if (file.size > MAX) throw new ShopError(413, "That photo is too large.");
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ok = (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0x52 && b[8] === 0x57);
  if (!ok) throw new ShopError(400, "Use a JPG, PNG or WebP photo.");
  return file;
}

export async function tryOn(env: Env, form: FormData, who: string, kind: "customer" | "staff") {
  if (!tryOnReady(env)) throw new ShopError(503, "The preview isn't switched on yet.", "off");
  if (form.get("agreed") !== "yes") throw new ShopError(400, "Please confirm that this is your own photo and you are 18 or older.");
  const [person, saree] = await Promise.all([photo(form, "person"), photo(form, "saree")]);

  // Counted before the work starts, so many taps at once can't slip past the limit.
  const add = (n: number) => env.DB.batch(["all", who].map((w) => env.DB.prepare("INSERT INTO usage (day, who, count) VALUES (?1, ?2, ?3) ON CONFLICT (day, who) DO UPDATE SET count = count + ?3 RETURNING count").bind(today(), w, n)));
  const [all, mine] = (await add(1)).map((r) => (r.results[0] as { count: number }).count);
  if (all > PER_DAY.all || mine > PER_DAY[kind]) {
    await add(-1);
    throw new ShopError(429, mine > PER_DAY[kind] ? `You've used today's ${PER_DAY[kind]} previews. Come back tomorrow, or use the Gemini way below.` : "Today's free previews are used up. Come back tomorrow, or use the Gemini way below.", "limit");
  }

  try {
    const ask = new FormData();
    ask.set("prompt", PROMPT);
    ask.set("input_image_0", person);
    ask.set("input_image_1", saree);
    ask.set("width", "768");
    ask.set("height", "1152");
    const packed = new Response(ask);
    const { AI, AI_STANDIN } = env as WithAi;
    const answer = AI_STANDIN
      ? ((await (await fetch(AI_STANDIN, { method: "POST", body: packed.body, headers: { "content-type": packed.headers.get("content-type")! } })).json()) as { image?: string })
      : ((await AI!.run(MODEL, { multipart: { body: packed.body!, contentType: packed.headers.get("content-type")! } } as never)) as { image?: string });
    if (!answer.image) throw new Error("no image came back");
    const bytes = Uint8Array.from(atob(answer.image), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { "content-type": bytes[0] === 0x89 ? "image/png" : "image/jpeg", "cache-control": "no-store" } });
  } catch (e) {
    await add(-1);
    console.error(JSON.stringify({ at: "try-on", error: String(e) }));
    throw new ShopError(502, "The preview didn't work this time. Try another photo, standing and facing the camera.", "failed");
  }
}
