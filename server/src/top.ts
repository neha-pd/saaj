/** The full-width posters at the top of the home page. What they look like is in src/lib/top-posters.ts. */
import { z } from "zod";
import { day, line, link, picture } from "./fields";
import { parse } from "./shop";
import { ShopError, indiaDay, randomId } from "./util";
import { MOST_POSTERS, NEW_POSTER, type ShownPoster, type TopPoster } from "../../src/lib/top-posters";

const fields = z
  .object({
    kind: z.enum(["words", "picture"]), photo: picture, phonePhoto: picture, title: line(80), line: line(160), highlight: line(30), place: line(160), timing: line(80),
    startsOn: day, endsOn: day, showFrom: day, button: line(30), buttonLink: link, side: z.enum(["left", "center", "right"]), focus: z.number().min(0).max(100).transform(Math.round), ratio: z.number().min(0).max(20), active: z.boolean(),
    /** 1 = first. */
    place_in_row: z.number().int().min(1).max(MOST_POSTERS),
  })
  .partial();

async function stored(env: Env): Promise<TopPoster[]> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'top'").first<{ value: string }>();
  return row ? (JSON.parse(row.value) as TopPoster[]).map((p) => ({ ...NEW_POSTER, ...p })) : [];
}
const keep = (env: Env, list: TopPoster[]) => env.DB.prepare("INSERT INTO settings (key, value) VALUES ('top', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(JSON.stringify(list)).run();

/** Why a poster is or isn't on the site today. */
function stateOf(p: TopPoster) {
  const today = indiaDay();
  return !p.active ? "off" : p.endsOn && p.endsOn < today ? "over" : p.showFrom && p.showFrom > today ? "waiting" : "showing";
}
const told = (list: TopPoster[]) => list.map((p) => ({ ...p, state: stateOf(p) }));
export type AdminPoster = ReturnType<typeof told>[number];

export const listTop = async (env: Env) => told(await stored(env));

export const shownTop = async (env: Env): Promise<ShownPoster[]> => (await stored(env)).filter((p) => stateOf(p) === "showing").map(({ active: _a, showFrom: _f, ...p }) => p);

/** Adds a poster in front of the others, or changes one. */
export async function saveTop(env: Env, input: unknown, id?: string) {
  const { place_in_row: spot, ...change } = parse(fields, input);
  const list = await stored(env);
  const at = list.findIndex((p) => p.id === id);
  if (id && at < 0) throw new ShopError(404, "That poster isn't there any more.", "not_found");
  if (!id && list.length >= MOST_POSTERS) throw new ShopError(409, `There is room for ${MOST_POSTERS} posters. Delete an old one first.`, "full");
  const p: TopPoster = { ...NEW_POSTER, ...(list[at] ?? { id: randomId(6) }), ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) };
  if (!p.photo) throw new ShopError(400, "Choose a picture for the poster.");
  if (!p.title) throw new ShopError(400, p.kind === "picture" ? "Say in a few words what the poster is about. People who can't see it hear this." : "Write the poster's headline.");
  if (p.startsOn && p.endsOn && p.endsOn < p.startsOn) throw new ShopError(400, "The last day is before the first day.");
  if (p.showFrom && p.endsOn && p.endsOn < p.showFrom) throw new ShopError(400, "It would be over before it goes up. Check the dates.");
  const rest = list.filter((x) => x.id !== p.id);
  rest.splice(spot ? spot - 1 : Math.max(at, 0), 0, p);
  await keep(env, rest);
  return { saved: p.id, posters: told(rest) };
}

export async function deleteTop(env: Env, id: string) {
  const list = await stored(env);
  const rest = list.filter((p) => p.id !== id);
  if (rest.length === list.length) throw new ShopError(404, "That poster isn't there any more.", "not_found");
  await keep(env, rest);
  return { posters: told(rest) };
}
