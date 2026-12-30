/** What every chat tool uses: how answers go back, what a tool may do, and how a saree or picture is named. */
import { z } from "zod";
import * as shop from "./shop";
import { fromTray, markUsed } from "./tray";
import { ShopError } from "./util";

type Block = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
export type Result = { content: Block[]; structuredContent?: Record<string, unknown>; isError?: boolean };

export const reply = (data: unknown): Result => ({ content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data) }] });

/** Rule breaks ("₹2,499 is still due") go back as readable answers. Anything else is logged and kept private. */
export const answer = async (work: () => Promise<Result>): Promise<Result> => {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ShopError) return { ...reply(e.message), isError: true };
    console.error(JSON.stringify({ at: "mcp", error: e instanceof Error ? (e.stack ?? e.message) : String(e) }));
    return { ...reply("Something went wrong in the shop system. Try again in a minute."), isError: true };
  }
};
export const guard = (work: () => Promise<unknown>) => answer(async () => reply(await work()));

export const READ = { readOnlyHint: true, openWorldHint: false };
export const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
export const RISKY = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

export const sareeRef = z.string().max(120).describe("The saree's slug or shop code. Use find_sarees first if you only know its name.");
export const shortSaree = (s: shop.Saree) => ({
  slug: s.slug, name: s.name, code: s.code, price: s.price, stock: s.stock ?? "not counted", onSite: !s.hidden, photos: s.photos.length, colours: s.colours.map((c) => c.name),
});

/** Every tool that shows a picture takes it from the same two places. */
export const pictureFrom = {
  uploadedPhoto: z.string().max(40).optional().describe("Id of a photo staff sent in, or of a finished poster: from uploaded_photos, make_poster or picture_from_link"),
  fromSaree: sareeRef.optional(), photoNumber: z.number().int().min(1).default(1).describe("Which photo of that saree"),
};
export type PictureRef = { uploadedPhoto?: string; fromSaree?: string; photoNumber: number };

export async function pickPicture(env: Env, { uploadedPhoto, fromSaree, photoNumber }: PictureRef, use = "the website") {
  if (uploadedPhoto) {
    const [row] = await fromTray(env, [uploadedPhoto]);
    await markUsed(env, [row.id], use);
    return { src: `/photos/${row.id}`, poster: row.kind === "poster", ratio: row.width / row.height };
  }
  if (!fromSaree) return undefined;
  const s = await shop.getSaree(env, fromSaree);
  const p = s.photos[photoNumber - 1];
  if (!p) throw new ShopError(400, `${s.name} has ${s.photos.length} photos.`);
  return { src: p.src, poster: false, ratio: p.width / p.height };
}
