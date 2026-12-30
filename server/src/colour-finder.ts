/**
 * Fills in a saree's colours from its photo, so the shop's colour filter looks after itself.
 *
 * Two ways of looking are combined: the browser measures the photo while it prepares the upload, and
 * Cloudflare's free AI looks at the saree and ignores the wall, floor and skin. If the AI is slow, off or
 * over its daily share, the measured colours are used. Colours that staff typed are never changed.
 */
import { z } from "zod";
import { COLOUR_NAMES, agree, type Colour } from "../../src/lib/colours";

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
/** About 10 units each. With the saree previews this stays inside the 10,000 free units a day. */
const PER_DAY = 80;
const WAIT = 9_000;

const ASK = `This photo shows a saree. Name the colour of the saree's cloth. Ignore the background, floor, wall, skin, hair and jewellery.
Choose only from: ${COLOUR_NAMES.join(", ")}.
Reply with JSON only: {"main": the colour covering most of the cloth, "border": the colour of its border or an empty text}`;

type WithAi = Env & { AI?: Ai; AI_STANDIN?: string };
type Reply = { response?: unknown; choices?: { message?: { content?: string } }[] };

const seen = z.array(z.object({ name: z.string().max(40), hex: z.string().regex(/^#[0-9a-f]{6}$/i) })).max(3);
/** What the browser measured. It comes from outside, so anything odd is dropped. */
export function measured(value: unknown): Colour[] {
  try {
    return seen.parse(JSON.parse(String(value))).filter((c) => COLOUR_NAMES.includes(c.name));
  } catch {
    return [];
  }
}

export function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

async function look(env: WithAi, photo: { bytes: ArrayBuffer; type: string }) {
  const live = env.AI && env.PUBLIC_URL.startsWith("https://");
  if (!live && !env.AI_STANDIN) return null;
  const day = new Date().toISOString().slice(0, 10);
  const count = await env.DB.prepare("INSERT INTO usage (day, who, count) VALUES (?, 'colours', 1) ON CONFLICT (day, who) DO UPDATE SET count = count + 1 RETURNING count").bind(day).first<{ count: number }>();
  if ((count?.count ?? 0) > PER_DAY) return null;
  const input = {
    messages: [{ role: "user", content: [{ type: "text", text: ASK }, { type: "image_url", image_url: { url: `data:${photo.type};base64,${base64(new Uint8Array(photo.bytes))}` } }] }],
    max_tokens: 200, temperature: 0, chat_template_kwargs: { enable_thinking: false },
  };
  const asked = env.AI_STANDIN
    ? fetch(`${env.AI_STANDIN}/colours`, { method: "POST", body: JSON.stringify(input) }).then((r) => r.json() as Promise<Reply>)
    : (env.AI!.run(MODEL as never, input as never) as Promise<Reply>);
  const reply = await Promise.race([asked, new Promise<null>((done) => setTimeout(done, WAIT, null))]);
  const said = reply?.choices?.[0]?.message?.content ?? reply?.response;
  const found = typeof said === "string" ? JSON.parse(/\{[\s\S]*\}/.exec(said)?.[0] ?? "null") : said;
  return z.object({ main: z.string().max(40), border: z.string().max(40).nullish().transform((v) => v ?? "") }).parse(found);
}

export async function findColours(env: Env, photo: { bytes: ArrayBuffer; type: string }, fromBrowser: Colour[]) {
  const said = await look(env, photo).catch((e) => {
    console.error(JSON.stringify({ at: "colours", error: String(e).slice(0, 300) }));
    return null;
  });
  return agree(said, fromBrowser);
}
