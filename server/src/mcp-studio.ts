/** Chat tools for pictures: photos staff send in, new sarees made from them, posters, and the full-width posters on top of the home page. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { READ, RISKY, WRITE, answer, guard, pictureFrom, pickPicture, reply, sareeRef, shortSaree, type Result } from "./mcp-kit";
import { BOX_TYPE, PHOTO_BOX, photoBox } from "./photo-box";
import { GROUNDS, LOOKS, SHAPES, drawnPoster } from "./poster-maker";
import * as shop from "./shop";
import { deleteTop, listTop, saveTop } from "./top";
import { PER_LINK, asPhoto, coloursOf, fromTray, listTray, lookAt, markUsed, trayFromLink, trayLink } from "./tray";

/** Chat apps put answers of more than about 150,000 letters aside. So: at most five pictures, and fewer when they are detailed. */
const AT_ONCE = 5;
const ROOM = 110_000;

export function pictureTools(server: McpServer, env: Env, me: shop.Actor, details: z.ZodRawShape) {
  const f = shop.sareeFields;

  server.registerResource("photo-box", PHOTO_BOX, { title: "Photo box", description: "Lets staff add photos inside the chat", mimeType: BOX_TYPE }, async () => ({
    contents: [{ uri: PHOTO_BOX, mimeType: BOX_TYPE, text: photoBox(env.PUBLIC_URL), _meta: { ui: { csp: { connectDomains: [env.PUBLIC_URL] }, prefersBorder: true } } }],
  }));

  server.registerTool(
    "photo_box",
    {
      title: "Add photos",
      description:
        `Opens a box in the chat where staff add up to ${PER_LINK} photos from their phone or computer, and gives a link that does the same. Use it whenever a photo is needed: new sarees for stock, a poster, a new picture for the website. ` +
        "You can see a photo that was attached to the chat, but its file can't reach the shop from there. So take the details from it, and ask staff to add the same photo in this box. When they say it's done, call uploaded_photos.",
      annotations: WRITE, _meta: { ui: { resourceUri: PHOTO_BOX }, "ui/resourceUri": PHOTO_BOX },
    },
    () =>
      answer(async () => {
        const { page, send } = await trayLink(env, me);
        return { ...reply({ say: "Add the photos in the box above. If you don't see a box, open this link on your phone or computer. It works for 24 hours. Then come back and say it's done.", link: page }), structuredContent: { page, send } };
      }),
  );

  server.registerTool(
    "uploaded_photos",
    {
      title: "Look at the photos staff sent",
      description: `Shows the photos staff added with photo_box or a link and nobody has used yet, in the order they were added, ${AT_ONCE} pictures at a time. Look at each one before you name a saree: say only what you can see (colour, motif, border), and never guess the fabric or weave.`,
      inputSchema: { from: z.number().int().min(1).default(1).describe("Start at this photo"), alsoUsed: z.boolean().default(false).describe("Also show photos that were already used") }, annotations: READ,
    },
    ({ from, alsoUsed }) =>
      answer(async (): Promise<Result> => {
        const rows = await listTray(env, me, { used: alsoUsed });
        if (!rows.length) return reply("No photos are waiting. Open photo_box so staff can add some.");
        const pictures = await Promise.all(rows.slice(from - 1, from - 1 + AT_ONCE).map((r) => lookAt(env, r.id)));
        const now: typeof pictures = [];
        let size = 0;
        for (const p of pictures) {
          size += p?.data.length ?? 0;
          if (now.length && size > ROOM) break;
          now.push(p);
        }
        const list = rows.map((r, i) => ({ photo: i + 1, id: r.id, name: r.name, kind: r.kind, shape: r.width > r.height * 1.1 ? "wide" : r.height > r.width * 1.1 ? "tall" : "square", added: r.created_at, ...(r.used_for && { usedFor: r.used_for }) }));
        const more = rows.length > from - 1 + now.length ? `Call again with from ${from + now.length} to see the next ones.` : undefined;
        return { content: [...reply({ photos: list, more }).content, ...now.flatMap((p, i) => (p ? [{ type: "text" as const, text: `Photo ${from + i}:` }, p] : []))] };
      }),
  );

  server.registerTool(
    "picture_from_link",
    {
      title: "Bring in a picture from a link",
      description: "Fetches a picture from a public https link, such as a design exported from Canva or a file shared from Google Drive, and puts it with the uploaded photos. Returns its id. Use only links staff gave you or that another connected app just made for them.",
      inputSchema: { link: z.string().max(2000), name: z.string().max(120).default("") }, annotations: { ...WRITE, openWorldHint: true },
    },
    (input) => answer(async () => {
      const id = await trayFromLink(env, me, input);
      const picture = await lookAt(env, id);
      return { content: [...reply({ id }).content, ...(picture ? [picture] : [])] };
    }),
  );

  const photosOf = z.array(z.string().max(40)).max(shop.MAX_PHOTOS).describe("Ids from uploaded_photos. The first is the main photo");
  const sareeFields = { name: f.name, price: f.price.describe("Rupees. null = price on request"), stock: f.stock.describe("Pieces in hand. null = not counted"), ...details } as { name: typeof f.name; price: typeof f.price; stock: typeof f.stock };
  const add = async ({ photos, ...input }: { photos: string[]; name: string; colours?: unknown }, onSite: boolean) => {
    const rows = await fromTray(env, photos);
    const colours = input.colours ?? (rows[0] ? await coloursOf(env, rows[0]) : undefined);
    const saree = await shop.createSaree(env, { ...input, ...(colours !== undefined && { colours }), photos: rows.map((r) => asPhoto(r, input.name)), hidden: !onSite });
    if (rows.length) await markUsed(env, rows.map((r) => r.id), saree.name);
    return saree;
  };

  server.registerTool(
    "add_saree",
    {
      title: "Add a saree",
      description: "Adds one new saree to stock. With photos (ids from uploaded_photos) it goes on the website at once, unless showOnSite is false. Without photos it stays hidden and you get a link for adding them. Only include details staff gave you or that you can see in the photo: never invent fabric, weave or price.",
      inputSchema: { ...sareeFields, photos: photosOf.default([]), showOnSite: z.boolean().default(true) }, annotations: WRITE,
    },
    ({ showOnSite, ...input }) =>
      guard(async () => {
        const saree = await add(input, showOnSite);
        if (saree.photos.length) return { added: shortSaree(saree), page: saree.hidden ? "Hidden for now" : `${env.PUBLIC_URL}/products/${saree.slug}/` };
        const { url } = await shop.createUploadLink(env, saree.slug, me);
        return { added: shortSaree(saree), nextStep: "Open this link on your phone to add photos, then tap 'Put it on the site'. It works for 24 hours.", uploadLink: url };
      }),
  );

  server.registerTool(
    "add_sarees_from_photos",
    {
      title: "Add many sarees from photos",
      description: "Adds several new sarees to stock at once, each with its own uploaded photos. Before calling, show staff a short list (photo, name, price, pieces) and get a yes. Ask for any price or number of pieces they didn't give.",
      inputSchema: { sarees: z.array(z.object({ ...sareeFields, photos: photosOf.min(1) })).min(1).max(15), showOnSite: z.boolean().default(true) }, annotations: WRITE,
    },
    ({ sarees, showOnSite }) =>
      guard(async () => {
        await fromTray(env, sarees.flatMap((s) => s.photos)); // a wrong id stops everything before anything is added
        const added = [], failed = [];
        // One after the other, so two sarees with the same name get different addresses.
        for (const s of sarees) {
          try {
            added.push(shortSaree(await add(s, showOnSite)));
          } catch (e) {
            if (!(e instanceof Error)) throw e;
            failed.push({ name: s.name, why: e.message });
          }
        }
        return { added, ...(failed.length && { failed }), shop: `${env.PUBLIC_URL}/shop/` };
      }),
  );

  server.registerTool(
    "add_photos_to_saree",
    { title: "Add photos to a saree", description: "Puts uploaded photos on a saree that is already in the shop. asMain puts them in front. To take photos off or change their order, use arrange_saree_photos.", inputSchema: { saree: sareeRef, photos: photosOf.min(1), asMain: z.boolean().default(false) }, annotations: WRITE },
    ({ saree, photos, asMain }) =>
      guard(async () => {
        const [s, rows] = await Promise.all([shop.getSaree(env, saree), fromTray(env, photos)]);
        const fresh = rows.map((r) => asPhoto(r, s.name)).filter((p) => !s.photos.some((x) => x.src === p.src));
        const done = await shop.updateSaree(env, s.slug, { photos: asMain ? [...fresh, ...s.photos] : [...s.photos, ...fresh] });
        await markUsed(env, photos, s.name);
        return shortSaree(done);
      }),
  );

  /* ------------------------------------------------------------------ posters */

  const designer = (p: Record<string, unknown>) => `${env.PUBLIC_URL}/dashboard/?${new URLSearchParams({ tab: "posters", ...Object.fromEntries(Object.entries(p).filter(([, v]) => v).map(([k, v]) => [k, String(v)])) })}`;
  server.registerTool(
    "make_poster",
    {
      title: "Make a poster",
      description:
        "Draws a finished SAAJ poster for a stall, new sarees or an offer, with the logo, the words, a picture and a QR code. Shows it here and returns its id, a link to download it, and a link to change it by hand. To change it, call this again with the new words or picture. " +
        "Then ask where it should go: put_poster_on_top (full width on the home page), add_event (popup), or a saree email. For the top of the home page a words poster made there directly fits phones and computers better than a finished picture.",
      inputSchema: {
        kind: z.enum(["event", "new", "offer"]), title: z.string().max(60), line: z.string().max(90).default("").describe("Short line under the title"), highlight: z.string().max(24).default("").describe("One big thing, such as Stall 22 or 10% off"),
        place: z.string().max(90).default(""), timing: z.string().max(50).default(""), startsOn: z.string().default("").describe("YYYY-MM-DD"), endsOn: z.string().default("").describe("YYYY-MM-DD"),
        design: z.enum(LOOKS).optional().describe("parrots, peacock and gold = a saree in an arch; marigold and zari = on dark cloth; stall = our stall; photo = the picture you name"), background: z.enum(GROUNDS).optional(),
        shape: z.enum(SHAPES).default("post").describe("post = Instagram, story = Status, square, print = A4"), qrCode: z.enum(["site", "instagram", "whatsapp", "none"]).default("site"), forPopup: z.boolean().default(false).describe("true when it will be a popup on the website: the logo then makes room for the close button"), ...pictureFrom,
      },
      annotations: WRITE,
    },
    ({ uploadedPhoto, fromSaree, photoNumber, design, background, qrCode, ...p }) =>
      answer(async () => {
        const photo = (await pickPicture(env, { uploadedPhoto, fromSaree, photoNumber }, `Poster: ${p.title}`))?.src ?? "";
        const change = designer({ ...p, photo });
        const made = await drawnPoster(env, me, { ...p, look: design ?? (photo ? "photo" : undefined), ground: background, code: qrCode, photo });
        if (!made) return reply({ note: "The poster couldn't be drawn here right now. This link opens it finished, ready to download, share or put on the website.", open: change });
        const picture = await lookAt(env, made.id);
        return { content: [...reply({ id: made.id, download: `${env.PUBLIC_URL}/photos/${made.id}`, changeByHand: change }).content, ...(picture ? [picture] : [])] };
      }),
  );

  const words = {
    title: z.string().max(80).describe("Headline"), line: z.string().max(160).describe("Small line under it"), highlight: z.string().max(30).describe("Small label above it, such as Stall 22 or 10% off"),
    place: z.string().max(160), timing: z.string().max(80), startsOn: z.string().describe("First day, YYYY-MM-DD. Written on the poster"), endsOn: z.string().describe("Last day, YYYY-MM-DD. Written on the poster, which leaves the site after it"),
    showFrom: z.string().describe("Goes up on this day, YYYY-MM-DD. Empty = now"), button: z.string().max(30), buttonLink: z.string().max(500).describe("A page such as /shop, or a full https link"),
    side: z.enum(["left", "center", "right"]).describe("Where the words stand on a computer"), focus: z.number().min(0).max(100).describe("Which part of a tall photo stays in view on wide screens: 0 top, 100 bottom"),
    position: z.number().int().min(1).max(6).describe("1 = first"), active: z.boolean().describe("false takes it off the site but keeps it"),
  };
  server.registerTool(
    "put_poster_on_top",
    {
      title: "Full-width poster on the home page",
      description:
        "Puts a poster across the full width at the very top of the website, live at once, or changes one that is there (give its id). While a poster is up, it stands in for the big photo with price tags; when none is left, that photo comes back by itself. Up to 6 posters take turns. " +
        "Best: a photo (uploaded, or from a saree) with title and button, and the website writes the words on it so they fit every screen. If the picture is a finished poster with words on it, it is shown whole: then title says what it is about, for people who can't see it. Send only what should change.",
      inputSchema: {
        id: z.string().max(20).optional().describe("Which poster to change. Leave out for a new one. Ids are in get_website"), ...Object.fromEntries(Object.entries(words).map(([k, v]) => [k, v.optional()])), ...pictureFrom,
        finishedPoster: z.boolean().optional().describe("true when the picture already has all the words on it"), phonePhoto: z.string().max(40).optional().describe("Id of an uploaded photo to use on phones instead, best a tall one"),
      } as { id: z.ZodOptional<z.ZodString>; finishedPoster: z.ZodOptional<z.ZodBoolean>; phonePhoto: z.ZodOptional<z.ZodString> } & { [K in keyof typeof words]: z.ZodOptional<(typeof words)[K]> } & typeof pictureFrom,
      annotations: RISKY,
    },
    ({ id, uploadedPhoto, fromSaree, photoNumber, finishedPoster, phonePhoto, position, ...change }) =>
      guard(async () => {
        const photo = await pickPicture(env, { uploadedPhoto, fromSaree, photoNumber }, "On top of the home page");
        const phone = phonePhoto ? await pickPicture(env, { uploadedPhoto: phonePhoto, photoNumber: 1 }, "On top of the home page") : undefined;
        const kind = finishedPoster ?? photo?.poster;
        const { saved, posters } = await saveTop(env, { ...change, ...(photo && { photo: photo.src, ratio: photo.ratio }), ...(phone && { phonePhoto: phone.src }), ...(kind !== undefined && { kind: kind ? "picture" : "words" }), ...(position && { place_in_row: position }) }, id);
        return { poster: posters.find((p) => p.id === saved), onTop: posters.map((p) => ({ id: p.id, title: p.title, state: p.state })), live: env.PUBLIC_URL };
      }),
  );
  server.registerTool("remove_top_poster", { title: "Delete a poster from the top", description: "Deletes a full-width poster for good. To take it down for now, use put_poster_on_top with its id and active false.", inputSchema: { id: z.string().max(20) }, annotations: RISKY }, ({ id }) =>
    guard(async () => ({ left: (await deleteTop(env, id)).posters.map((p) => ({ id: p.id, title: p.title, state: p.state })) })),
  );
  server.registerTool("top_posters", { title: "Posters on top of the home page", description: "The full-width posters at the top of the website and whether each is showing, waiting for its day, off or over.", annotations: READ }, () => guard(() => listTop(env)));
}
