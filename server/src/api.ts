/** The JSON API behind the website (/api/…) and the dashboard (/api/admin/…). */
import { z } from "zod";
import * as auth from "./auth";
import * as alerts from "./alerts";
import { closedNow, setClosed } from "./closed";
import * as people from "./customers";
import { GROUPS } from "./fields";
import * as instagram from "./instagram";
import * as inbox from "./inbox";
import * as offers from "./offers";
import * as outreach from "./outreach";
import { coloursFromPhoto, savePhoto, storePhoto } from "./photos";
import * as shop from "./shop";
import * as site from "./site";
import { deleteTop, saveTop } from "./top";
import { addToTray, openTray } from "./tray";
import { countSeen, visitReport } from "./visits";
import { PROMPT, tryOn, tryOnStatus } from "./tryon";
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

/** The photo box inside a chat app sends from another address. Its key is in the link and no cookie is involved, so any page may ask. */
const FROM_CHAT = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST", "access-control-max-age": "86400" };

const withPasscode = z.object({ passcode: z.string().max(80) });

export async function handleApi(request: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const { method } = request;
  const path = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  const route = `${method} ${path}`;
  const q = url.searchParams;

  /* ---- the photo tray: the link itself is the key ---- */
  if (path === "tray") {
    if (method === "OPTIONS") return new Response(null, { status: 204, headers: FROM_CHAT });
    try {
      return json(method === "POST" ? await addToTray(env, q.get("t") ?? "", await request.formData()) : await openTray(env, q.get("t") ?? ""), 200, FROM_CHAT);
    } catch (e) {
      if (e instanceof ShopError) return json({ error: e.message, code: e.code }, e.status, FROM_CHAT);
      throw e;
    }
  }
  if (method !== "GET") sameSite(request, url);

  /* ---- website ---- */
  if (route === "GET catalogue") {
    const [catalogue, content, open, closed] = await Promise.all([shop.publicCatalogue(env), site.publicSite(env), offers.publicOffers(env), closedNow(env)]);
    // While the shop is closed, the team can still try it out. Everyone else sees that orders are paused.
    const team = closed != null && (await auth.currentStaff(env, request)) != null;
    return json({ ...catalogue, ...(closed && { ordersOpen: catalogue.ordersOpen && team, closed: { opensAt: closed.opensAt, team } }), site: content, offers: open });
  }
  if (route === "GET reels") return json(await instagram.publicReels(env), 200, { "cache-control": "public, max-age=300" });
  const reel = method === "GET" && /^reels\/(\d+)\/(cover|video)$/.exec(path);
  if (reel) return instagram.reelFile(env, reel[1], reel[2] as "cover" | "video");
  if (route === "POST orders") {
    const { success } = await env.ORDER_LIMIT.limit({ key: `order:${request.headers.get("cf-connecting-ip") ?? "local"}` });
    if (!success) throw new ShopError(429, "Too many orders from this connection. Wait a minute, or message us on WhatsApp.", "slow_down");
    if ((await closedNow(env)) && !(await auth.currentStaff(env, request))) throw new ShopError(503, "The shop is closed for a little while. Please message us on WhatsApp.", "closed");
    const order = await shop.placeWebsiteOrder(env, await body(request), await alerts.alertsOn(env), await people.currentCustomer(env, request));
    // The customer gets their answer now; the team's email follows by itself.
    if (order.alert === "waiting") ctx.waitUntil(alerts.sendOrderAlert(env, order.id));
    return json({ id: order.id, number: order.number }, 201);
  }
  if (route === "POST seen") {
    await countSeen(env, request, await body(request));
    return new Response(null, { status: 204 });
  }
  if (method === "GET" && path.startsWith("orders/")) return json(await shop.customerOrder(env, path.slice(7)));

  /* ---- customer accounts ---- */
  if (path === "me" || path.startsWith("me/") || path === "offer-check" || path === "offer-look" || path === "stop-offers" || path === "try-on") return handleCustomer(request, env, url, route, ctx);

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
    const typed = await body(request);
    const staff = typeof typed === "object" && typed && "passcode" in typed ? await auth.staffByPasscode(env, shop.parse(withPasscode, typed).passcode) : await auth.staffByPassword(env, typed);
    return json({ staff }, 200, { "set-cookie": await auth.startSession(env, staff.id) });
  }
  if (route === "DELETE admin/session") {
    await auth.endSession(env, request);
    return json({ ok: true }, 200, { "set-cookie": auth.endCookie });
  }
  if (route === "POST admin/forgot") {
    await auth.limitLogin(env, request);
    await auth.forgotPassword(env, await body(request), (work) => ctx.waitUntil(work));
    return json({ ok: true });
  }
  if (route === "POST admin/reset") {
    await auth.limitLogin(env, request);
    const staff = await auth.finishReset(env, await body(request));
    return json({ staff }, 200, { "set-cookie": await auth.startSession(env, staff.id) });
  }
  if (route === "POST admin/setup") {
    await auth.limitLogin(env, request);
    const owner = await auth.setupOwner(env, await body(request));
    return json({ staff: { id: owner.id, name: owner.name, role: owner.role }, passcode: owner.passcode }, 201, { "set-cookie": await auth.startSession(env, owner.id) });
  }

  if (path.startsWith("admin/")) return handleAdmin(request, env, method, path.slice(6), q, await auth.requireStaff(env, request));
  throw new ShopError(404, "Not found.", "not_found");
}

async function handleCustomer(request: Request, env: Env, url: URL, route: string, ctx: ExecutionContext): Promise<Response> {
  const signedIn = async (id: string, status = 200) => json(await people.account(env, (await env.DB.prepare("SELECT * FROM customers WHERE id = ?").bind(id).first())!), status, { "set-cookie": await people.customerSession(env, id) });
  switch (route) {
    case "GET me": {
      const [me, settings] = await Promise.all([people.currentCustomer(env, request), people.customerSettings(env)]);
      return json({ ...settings, me: me ? await people.account(env, me) : null });
    }
    case "POST me/join":
      await auth.limitLogin(env, request);
      return signedIn(await people.join(env, await body(request)), 201);
    case "POST me/sign-in":
      await auth.limitLogin(env, request);
      return signedIn(await people.signIn(env, await body(request)));
    case "POST me/forgot":
      await auth.limitLogin(env, request);
      await people.forgotPin(env, await body(request), (work) => ctx.waitUntil(work));
      return json({ ok: true });
    case "POST me/reset":
      await auth.limitLogin(env, request);
      return signedIn(await people.finishPinReset(env, await body(request)));
    case "POST me/google":
      await auth.limitLogin(env, request);
      return signedIn(await people.signInWithGoogle(env, await body(request)));
    case "PATCH me":
      return json(await people.updateAccount(env, await people.requireCustomer(env, request), await body(request)));
    case "POST me/orders": {
      const me = await people.requireCustomer(env, request);
      await people.claimOrder(env, me, shop.parse(z.object({ id: z.string().max(60) }), await body(request)).id);
      return json(await people.account(env, me));
    }
    case "DELETE me":
      await people.endCustomerSession(env, request);
      return json({ ok: true }, 200, { "set-cookie": people.endCustomerCookie });
    case "POST offer-check":
      await auth.limitLogin(env, request);
      return json(await offers.checkOffer(env, await body(request), (await people.currentCustomer(env, request))?.id));
    case "POST offer-look":
      await auth.limitLogin(env, request);
      return json(await offers.lookAtOffer(env, await body(request)));
    // Mail apps send this by themselves when someone presses their own Unsubscribe button.
    case "POST stop-offers":
      await people.stopOffers(env, url.searchParams.get("c") ?? "", url.searchParams.get("k") ?? "");
      return json({ ok: true });
    case "GET try-on": {
      const me = await people.currentCustomer(env, request);
      return json({ ...(await tryOnStatus(env, me?.id ?? null, "customer")), prompt: PROMPT, signedIn: Boolean(me) });
    }
    case "POST try-on": {
      const me = await people.requireCustomer(env, request);
      return tryOn(env, await request.formData(), me.id, "customer");
    }
  }
  throw new ShopError(404, "Not found.", "not_found");
}

const uploadView = (s: shop.Saree) => ({ name: s.name, slug: s.slug, photos: s.photos, hidden: s.hidden, max: shop.MAX_PHOTOS });

async function handleAdmin(request: Request, env: Env, method: string, path: string, q: URLSearchParams, me: shop.Actor): Promise<Response> {
  const [area, ref = "", action = "", part = ""] = path.split("/").map(decodeURIComponent);
  const route = `${method} ${area}${ref ? "/:id" : ""}${action ? `/${action}` : ""}`;

  /** One order, with the WhatsApp messages that fit it now. */
  const order = async (o: shop.Order) => json({ ...o, messages: await shop.orderMessages(env, o) });

  switch (route) {
    case "GET summary":
      return json({ ...(await shop.summary(env)), closed: await closedNow(env) });
    case "PUT closed":
      return json({ closed: await setClosed(env, await body(request), me) });
    case "GET visits":
      return json(await visitReport(env, q.get("days") === "30" ? 30 : 7));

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
      return order(await shop.getOrder(env, ref));
    case "POST orders/:id/amounts":
      return order(await shop.setAmounts(env, ref, await body(request), me));
    case "POST orders/:id/payments":
      return order(await shop.recordPayment(env, ref, await body(request), me));
    case "DELETE orders/:id/payments":
      return order(await shop.undoPayment(env, ref, Number(part) || 0, me));
    case "POST orders/:id/status":
      return order(await shop.setStatus(env, ref, await body(request), me));
    case "POST orders/:id/customer":
      return order(await shop.updateCustomer(env, ref, await body(request), me));
    case "POST orders/:id/notes":
      return order(await shop.addNote(env, ref, await body(request), me));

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
    case "POST sarees/:id/colours":
      return json(await coloursFromPhoto(env, ref, await body(request)));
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
    case "POST posters":
      return json(await saveTop(env, await body(request)), 201);
    case "PATCH posters/:id":
      return json(await saveTop(env, await body(request), ref));
    case "DELETE posters/:id":
      return json(await deleteTop(env, ref));
    case "POST site-photos":
      return json(await storePhoto(env, await request.formData()), 201);
    case "POST notices":
      return json(await site.saveNotice(env, await body(request)), 201);
    case "PATCH notices/:id":
      return json(await site.saveNotice(env, await body(request), ref));
    case "DELETE notices/:id":
      return json(await site.deleteNotice(env, ref));

    case "GET customers":
      return json(await people.listCustomers(env, { group: shop.parse(z.enum(GROUPS), q.get("group") ?? "everyone"), search: q.get("search") ?? "" }));
    case "PATCH customers/:id":
      await people.saveCustomerNote(env, ref, await body(request));
      return json({ ok: true });
    case "POST customers/:id/pin":
      return json(await people.resetPin(env, ref));
    case "GET offers":
      return json(await offers.offerReport(env, { of: q.get("of") ?? "", days: q.get("days") === "90" ? 90 : 30 }));
    case "POST offers":
      return json(await offers.saveOffer(env, await body(request)), 201);
    case "DELETE offers/:id":
      return json(await offers.deleteOffer(env, ref));
    case "POST vouchers":
      return json(await offers.makeVouchers(env, await body(request)), 201);
    case "PATCH vouchers":
      return json(await offers.changeSet(env, await body(request)));
    case "GET messages":
      return json(await outreach.listMessages(env));
    case "POST messages":
      return json(await outreach.sendMessage(env, await body(request), me), 201);
    case "GET try-on":
      return json({ ...(await tryOnStatus(env, me.id, "staff")), prompt: PROMPT });
    case "POST try-on":
      return tryOn(env, await request.formData(), me.id, "staff");
    case "GET google":
      return json(await people.customerSettings(env));
    case "PUT google":
      auth.requireOwner(me);
      return json(await people.saveGoogleClient(env, await body(request)));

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
    case "GET chats":
      return json(await inbox.listChats(env, q.get("more") === "1"));
    case "GET chats/:id":
      return json(await inbox.readChat(env, ref));
    case "POST chats/:id":
      return json(await inbox.replyTo(env, ref, await body(request)));
    case "PATCH reels/:id":
      return json(await instagram.updateReel(env, ref, await body(request)));
    case "POST reels/:id/video":
      return json(await instagram.uploadReelVideo(env, ref, await request.formData(), me));

    case "GET sign-in":
      return json(await env.DB.prepare("SELECT email, password_hash <> '' AS hasPassword FROM staff WHERE id = ?").bind(me.id).first());
    case "PUT sign-in": {
      const cookie = await auth.saveOwnSignIn(env, me, await body(request));
      return json({ ok: true }, 200, cookie ? { "set-cookie": cookie } : {});
    }
    case "GET staff":
      auth.requireOwner(me);
      return json(await auth.listStaff(env));
    case "POST staff":
      auth.requireOwner(me);
      return json(await auth.inviteStaff(env, await body(request)), 201);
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
