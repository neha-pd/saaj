/** The JSON API behind the website (/api/…) and the dashboard (/api/admin/…). */
import { z } from "zod";
import * as auth from "./auth";
import * as alerts from "./alerts";
import * as instagram from "./instagram";
import { savePhoto, storePhoto } from "./photos";
import * as shop from "./shop";
import * as site from "./site";
import { ShopError, json } from "./util";

const body = async (request: Request) => {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ShopError(415, "Send JSON.");
  if (Number(request.headers.get("content-length") ?? 0) > 100_000) throw new ShopError(413, "That's too much data.");
  try {
    return (await request.json()) as unknown;
  } catch {
    throw new ShopError(400, "That request wasn't readable.");
  }
};

/** Changes must come from our own pages, so another website can't act through a signed-in browser. */
function sameSite(request: Request, url: URL) {
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) throw new ShopError(403, "This request came from another website.");
}

const withPasscode = z.object({ passcode: z.string().max(80) });

export async function handleApi(request: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const { method } = request;
  if (method !== "GET") sameSite(request, url);
  const path = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  const route = `${method} ${path}`;
  const q = url.searchParams;

  /* ---- website ---- */
  if (route === "GET catalogue") {
    const [catalogue, content] = await Promise.all([shop.publicCatalogue(env), site.publicSite(env)]);
    return json({ ...catalogue, site: content });
  }
  if (route === "GET reels") return json(await instagram.publicReels(env), 200, { "cache-control": "public, max-age=300" });
  const reel = method === "GET" && /^reels\/(\d+)\/(cover|video)$/.exec(path);
  if (reel) return instagram.reelFile(env, reel[1], reel[2] as "cover" | "video");
  if (route === "POST orders") {
    const { success } = await env.ORDER_LIMIT.limit({ key: `order:${request.headers.get("cf-connecting-ip") ?? "local"}` });
    if (!success) throw new ShopError(429, "Too many orders from this connection. Wait a minute, or message us on WhatsApp.", "slow_down");
    const order = await shop.placeWebsiteOrder(env, await body(request), await alerts.alertsOn(env));
    // The customer gets their answer now; the team's email follows by itself.
    if (order.alert === "waiting") ctx.waitUntil(alerts.sendOrderAlert(env, order.id));
    return json({ id: order.id, number: order.number }, 201);
  }
  if (method === "GET" && path.startsWith("orders/")) return json(await shop.customerOrder(env, path.slice(7)));
  if (route === "POST subscribe") {
    const { success } = await env.ORDER_LIMIT.limit({ key: `news:${request.headers.get("cf-connecting-ip") ?? "local"}` });
    if (!success) throw new ShopError(429, "Please wait a minute and try again.", "slow_down");
    await shop.subscribe(env, await body(request));
    return json({ ok: true });
  }

  /* ---- photo upload links (no sign-in: the link itself is the key) ---- */
  if (path === "upload") {
    const saree = await shop.sareeForUploadLink(env, q.get("t") ?? "");
    if (method === "POST") return json(uploadView(await savePhoto(env, saree.slug, await request.formData())));
    if (method === "PUT") return json(uploadView(await shop.updateSaree(env, saree.slug, { hidden: false })));
    if (method === "GET") return json(uploadView(saree));
  }

  /* ---- sign-in ---- */
  if (route === "GET admin/session") {
    const staff = await auth.currentStaff(env, request);
    return json({ staff, needsSetup: staff ? false : await auth.needsSetup(env) });
  }
  if (route === "POST admin/session") {
    await auth.limitLogin(env, request);
    const { passcode } = shop.parse(withPasscode, await body(request));
    const staff = await auth.staffByPasscode(env, passcode);
    return json({ staff }, 200, { "set-cookie": await auth.startSession(env, staff.id) });
  }
  if (route === "DELETE admin/session") {
    await auth.endSession(env, request);
    return json({ ok: true }, 200, { "set-cookie": auth.endCookie });
  }
  if (route === "POST admin/setup") {
    await auth.limitLogin(env, request);
    const owner = await auth.setupOwner(env, await body(request));
    return json({ staff: { id: owner.id, name: owner.name, role: owner.role }, passcode: owner.passcode }, 201, { "set-cookie": await auth.startSession(env, owner.id) });
  }

  if (path.startsWith("admin/")) return handleAdmin(request, env, method, path.slice(6), q, await auth.requireStaff(env, request));
  throw new ShopError(404, "Not found.", "not_found");
}

const uploadView = (s: shop.Saree) => ({ name: s.name, slug: s.slug, photos: s.photos, hidden: s.hidden, max: shop.MAX_PHOTOS });

async function handleAdmin(request: Request, env: Env, method: string, path: string, q: URLSearchParams, me: shop.Actor): Promise<Response> {
  const [area, ref = "", action = ""] = path.split("/").map(decodeURIComponent);
  const route = `${method} ${area}${ref ? "/:id" : ""}${action ? `/${action}` : ""}`;

  switch (route) {
    case "GET summary":
      return json(await shop.summary(env));

    case "GET orders": {
      const queue = q.get("queue") ?? "all";
      return json(
        await shop.listOrders(env, {
          queue: shop.parse(z.enum(shop.QUEUES), queue),
          search: q.get("search") ?? "",
          before: Number(q.get("before")) || undefined,
        }),
      );
    }
    case "POST orders":
      return json(await shop.placeStaffOrder(env, await body(request), me), 201);
    case "GET orders/:id":
      return json(await shop.getOrder(env, ref));
    case "POST orders/:id/amounts":
      return json(await shop.setAmounts(env, ref, await body(request), me));
    case "POST orders/:id/payments":
      return json(await shop.recordPayment(env, ref, await body(request), me));
    case "POST orders/:id/status":
      return json(await shop.setStatus(env, ref, await body(request), me));
    case "POST orders/:id/customer":
      return json(await shop.updateCustomer(env, ref, await body(request), me));
    case "POST orders/:id/notes":
      return json(await shop.addNote(env, ref, await body(request), me));

    case "GET sarees":
      return json(await shop.listSarees(env, { search: q.get("search") ?? "" }));
    case "POST sarees":
      return json(await shop.createSaree(env, await body(request)), 201);
    case "GET sarees/:id":
      return json(await shop.getSaree(env, ref));
    case "PATCH sarees/:id":
      return json(await shop.updateSaree(env, ref, await body(request)));
    case "DELETE sarees/:id":
      auth.requireOwner(me);
      return json(await shop.deleteSaree(env, ref));
    case "POST sarees/:id/stock":
      return json(await shop.adjustStock(env, ref, shop.parse(z.object({ change: z.number().int().min(-1000).max(1000) }), await body(request)).change));
    case "POST sarees/:id/photos":
      return json(await savePhoto(env, (await shop.getSaree(env, ref)).slug, await request.formData()));
    case "POST sarees/:id/upload-link":
      return json({ url: (await shop.createUploadLink(env, ref, me)).url });

    case "GET settings":
      return json({ ...(await shop.getSettings(env)), geminiUrl: `${env.PUBLIC_URL}/mcp` });
    case "PATCH settings":
      auth.requireOwner(me);
      return json(await shop.saveSettings(env, await body(request)));
    case "GET site":
      return json(await site.adminSite(env));
    case "PATCH site":
      return json(await site.saveSite(env, await body(request)));
    case "POST site-photos":
      return json(await storePhoto(env, await request.formData()), 201);
    case "POST notices":
      return json(await site.saveNotice(env, await body(request)), 201);
    case "PATCH notices/:id":
      return json(await site.saveNotice(env, await body(request), ref));
    case "DELETE notices/:id":
      return json(await site.deleteNotice(env, ref));

    case "GET alerts":
      return json(await alerts.alertStatus(env));
    case "PUT alerts":
      auth.requireOwner(me);
      return json(await alerts.saveAlerts(env, await body(request)));
    case "DELETE alerts":
      auth.requireOwner(me);
      return json(await alerts.stopAlerts(env));

    case "GET instagram":
      return json(await instagram.instagramStatus(env));
    case "PUT instagram":
      auth.requireOwner(me);
      return json(await instagram.connectInstagram(env, await body(request)));
    case "DELETE instagram":
      auth.requireOwner(me);
      await instagram.disconnectInstagram(env);
      return json(await instagram.instagramStatus(env));
    case "PATCH instagram":
      return json(await instagram.saveReelTags(env, await body(request)));
    case "POST instagram":
      await instagram.syncReels(env);
      return json(await instagram.instagramStatus(env));
    case "PATCH reels/:id":
      return json(await instagram.updateReel(env, ref, await body(request)));
    case "POST reels/:id/video":
      return json(await instagram.uploadReelVideo(env, ref, await request.formData(), me));
    case "GET subscribers":
      return json(await shop.listSubscribers(env));

    case "GET staff":
      auth.requireOwner(me);
      return json(await auth.listStaff(env));
    case "POST staff":
      auth.requireOwner(me);
      return json(await auth.addStaff(env, await body(request)), 201);
    case "POST staff/:id/passcode":
      auth.requireOwner(me);
      return json(await auth.newStaffPasscode(env, ref));
    case "DELETE staff/:id":
      auth.requireOwner(me);
      await auth.removeStaff(env, ref, me);
      return json({ ok: true });
  }
  throw new ShopError(404, "Not found.", "not_found");
}
