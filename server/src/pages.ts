/** Pages the server writes itself: product pages with live details, the sitemap, and the Gemini permission page. */
import { AuthorizationError, CimdFetchError, type OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import * as auth from "./auth";
import { COLLECTIONS, getSaree, listSarees } from "./shop";
import { FAMILIES, colourFromPath, colourPath, familyOf } from "../../src/lib/colours";
import { SECTIONS, type HomeContent } from "../../src/lib/home-content";
import { photoSizes, topPostersHtml } from "../../src/lib/top-posters";
import { publicSite } from "./site";
import { ShopError, escapeHtml, scriptJson } from "./util";

const BRAND = "SAAJ – Threads of Tradition";

/**
 * /products/<slug>: serves the built page (or the blank saree page for sarees added
 * later) with the live name, price and photo written in, so Google and WhatsApp previews are right.
 */
export async function productPage(request: Request, env: Env, url: URL) {
  const slug = /^\/products\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1];
  if (!slug) return env.ASSETS.fetch(request);
  const saree = await getSaree(env, slug).catch(() => null);
  const notFound = async () => {
    const page = await env.ASSETS.fetch(new URL("/404.html", url));
    return new Response(page.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  };
  if (!saree || saree.slug !== slug || saree.hidden) return notFound();

  let page = await env.ASSETS.fetch(new URL(`/products/${slug}/`, url));
  const built = page.status === 200;
  if (!built) page = await env.ASSETS.fetch(new URL("/saree/", url));
  if (page.status !== 200) return notFound();

  const link = `${env.PUBLIC_URL}/products/${slug}/`;
  const title = `${/saree/i.test(saree.name) ? saree.name : `${saree.name} saree`} | ${BRAND}`;
  const images = saree.photos.map((p) => `${env.PUBLIC_URL}${p.src}`);
  const about = saree.description || `${saree.name} from ${BRAND}.`;
  const product = {
    "@context": "https://schema.org", "@type": "Product", name: saree.name, description: about, image: images, ...(saree.code && { sku: saree.code }),
    brand: { "@type": "Brand", name: BRAND }, ...(saree.colours.length && { color: saree.colours.map((c) => c.name).join(", ") }), ...(saree.fabric && { material: saree.fabric }),
    ...(saree.price != null && {
      offers: { "@type": "Offer", price: saree.price, priceCurrency: "INR", availability: `https://schema.org/${saree.stock === 0 ? "SoldOut" : "InStock"}`, itemCondition: "https://schema.org/NewCondition", seller: { "@id": `${env.PUBLIC_URL}/#store` }, url: link },
    }),
  };
  const data = [product, breadcrumb([["Home", `${env.PUBLIC_URL}/`], ["Sarees", `${env.PUBLIC_URL}/shop/`], [saree.name, link]])];
  // What WhatsApp, Instagram and Facebook show when someone shares the saree.
  const share: [string, string | number | null | undefined][] = [
    ["og:type", "product"], ["og:url", link], ["og:site_name", BRAND], ["og:locale", "en_IN"], ["og:image", images[0]], ["og:image:alt", images[0] && (saree.photos[0].alt || saree.name)],
    ["product:brand", "SAAJ"], ["product:condition", "new"], ["product:availability", saree.stock === 0 ? "out of stock" : "in stock"],
    ["product:price:amount", saree.price], ["product:price:currency", saree.price == null ? null : "INR"], ["product:retailer_item_id", saree.slug],
  ];
  return new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(title) })
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', set("content", about))
    .on('meta[property="og:title"], meta[name="twitter:title"]', set("content", title))
    .on('meta[name="robots"], meta[property^="og:image"], meta[name^="twitter:image"], meta[property="og:type"], meta[property="og:url"], meta[property="og:site_name"], meta[property="og:locale"]', drop)
    // Built pages already have this tag. Fill it in place: React stops trusting the page if it disappears.
    .on("script[data-product]", { element: (e) => void e.setInnerContent(scriptJson(data), { html: true }) })
    .on('link[rel="canonical"]', set("href", link))
    .on("head", {
      element: (e) =>
        void e.append(
          `${metaTags(share)}${built ? "" : `<script type="application/ld+json">${scriptJson(data)}</script>`}`,
          { html: true },
        ),
    })
    .transform(new Response(page.body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "strict-origin-when-cross-origin" } }));
}

const set = (attribute: string, value: string) => ({ element: (e: Element) => void e.setAttribute(attribute, value) });
const drop = { element: (e: Element) => void e.remove() };
const metaTags = (tags: [string, string | number | null | undefined][]) => tags.filter(([, v]) => v != null && v !== "").map(([k, v]) => `<meta property="${k}" content="${escapeHtml(String(v))}">`).join("");

const breadcrumb = (path: [string, string][]) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: path.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) });

type Shown = Awaited<ReturnType<typeof listSarees>>[number];
const ofColour = (s: Shown, family: string) => Boolean(s.colours[0]) && familyOf(s.colours[0]) === family;

/** /sarees/pink/ and /collections/festive-edit/: tells Google which sarees are on the page now, or to skip it while it is empty. */
export async function listPage(request: Request, env: Env, url: URL) {
  const page = await env.ASSETS.fetch(request);
  const [, kind, name] = /^\/(sarees|collections)\/([a-z-]+)\/$/.exec(url.pathname) ?? [];
  if (!name || page.status !== 200) return page;
  const family = colourFromPath(name);
  const mine = (await listSarees(env, { onlyVisible: true })).filter((s) => (kind === "sarees" ? family && ofColour(s, family) : (s.collections as string[]).includes(name)));
  const list = { "@context": "https://schema.org", "@type": "ItemList", itemListElement: mine.slice(0, 50).map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${env.PUBLIC_URL}/products/${s.slug}/`, name: s.name })) };
  const photo = mine.find((s) => s.photos[0])?.photos[0];
  const html = new HTMLRewriter();
  // Shared links show a saree of this colour or collection.
  if (photo) html.on('meta[property^="og:image"], meta[name^="twitter:image"]', drop);
  return html
    .on("head", { element: (e) => void e.append(mine.length ? `${photo ? metaTags([["og:image", `${env.PUBLIC_URL}${photo.src}`], ["og:image:alt", photo.alt]]) : ""}<script type="application/ld+json">${scriptJson(list)}</script>` : '<meta name="robots" content="noindex, follow">', { html: true }) })
    .transform(page);
}

/** The page is built in the usual order. This shows the team's own order at once, before the page's scripts run. */
const arranged = ({ order, off }: HomeContent) =>
  off.length === 0 && order.every((s, i) => s === SECTIONS[i])
    ? ""
    : `<style>.sj-home{display:flex;flex-direction:column}${order.map((s, i) => `[data-section=${s}]{order:${i}${off.includes(s) ? ";display:none" : ""}}`).join("")}</style>`;

/**
 * The home page with the team's own first screen written in, so visitors never see the
 * built-in photo flash up first. The page's script reads the same values from #saaj-site.
 */
export async function homePage(request: Request, env: Env) {
  const [page, { home, pictures, posters }] = await Promise.all([env.ASSETS.fetch(request), publicSite(env)]);
  if (page.status !== 200 || !page.headers.get("content-type")?.startsWith("text/html")) return page;

  const words = (value: string) => ({ element: (e: Element) => void e.setInnerContent(value) });
  const [first] = posters;
  const html = new HTMLRewriter()
    .on("[data-top-posters]", { element: (e) => void e.setInnerContent(topPostersHtml(posters), { html: true }) })
    .on("[data-hero=title]", words(home.title))
    .on("[data-hero=text]", words(home.text))
    .on("[data-hero=button]", { element: (e) => { e.setInnerContent(home.button); e.setAttribute("href", home.buttonLink); } })
    .on("[data-hero=photo]", { element: (e) => { if (first) e.setAttribute("loading", "lazy"); e.setAttribute("srcset", photoSizes(home.photo)); e.setAttribute("src", home.photo.startsWith("/site/") ? home.photo : `${home.photo}?w=1200`); } })
    // The browser asks for the first photo before the page's scripts run.
    .on('link[rel="preload"][as="image"]', { element: (e) => { if (first?.phonePhoto) return void e.remove(); e.setAttribute("imagesrcset", photoSizes(first?.photo ?? home.photo)); if (first) e.setAttribute("imagesizes", "100vw"); } })
    .on("head", { element: (e) => void e.append(`${arranged(home)}<script id="saaj-site" type="application/json">${scriptJson({ home, pictures, posters })}</script>`, { html: true }) })
    .transform(page);
  const headers = new Headers(html.headers);
  headers.delete("etag"); // the file's own tag would hide a changed first screen
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  return new Response(html.body, { status: 200, headers });
}

export async function sitemap(env: Env) {
  const pages = ["", "shop/", "collections/", "our-story/", "handloom-craft/", "contact/", "shipping-returns/", "privacy-policy/", "terms/"];
  const sarees = await listSarees(env, { onlyVisible: true });
  // Only colours and collections that have something to show.
  const lists = [
    ...FAMILIES.map((f) => ({ path: `sarees/${colourPath(f.name)}/`, has: sarees.filter((s) => ofColour(s, f.name)) })),
    ...COLLECTIONS.map((c) => ({ path: `collections/${c}/`, has: sarees.filter((s) => (s.collections as string[]).includes(c)) })),
  ].filter((l) => l.has.length);
  const newest = (list: Shown[]) => list.reduce((d, s) => (s.updatedAt > d ? s.updatedAt : d), "").slice(0, 10);
  const pictures = (s: Shown) => s.photos.slice(0, 10).map((p) => `<image:image><image:loc>${escapeHtml(env.PUBLIC_URL + p.src)}</image:loc></image:image>`).join("");
  const urls = [
    ...pages.map((p) => `<url><loc>${env.PUBLIC_URL}/${p}</loc></url>`),
    ...lists.map((l) => `<url><loc>${env.PUBLIC_URL}/${l.path}</loc><lastmod>${newest(l.has)}</lastmod></url>`),
    ...sarees.map((s) => `<url><loc>${env.PUBLIC_URL}/products/${s.slug}/</loc><lastmod>${s.updatedAt.slice(0, 10)}</lastmod>${pictures(s)}</url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls.join("")}</urlset>`, { headers: { "content-type": "application/xml" } });
}

/* ------------------------------------------- connecting Claude or Gemini */

/** Apps that may receive access. The Google ones are listed in Google's own connected-apps guide. */
const ALLOWED_HOSTS = ["oauth-redirect.googleusercontent.com", "oauth-redirect-sandbox.googleusercontent.com", "oauth-redirect-test.googleusercontent.com", "claude.ai", "claude.com"];

export function redirectAllowed(env: Env, uri: string) {
  const url = URL.parse(uri);
  if (!url) return false;
  const local = new URL(env.PUBLIC_URL).hostname === "localhost";
  return (url.protocol === "https:" && ALLOWED_HOSTS.includes(url.hostname)) || (local && ["localhost", "127.0.0.1"].includes(url.hostname));
}

const shell = (title: string, inner: string) => `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#fcf9f3;color:#1a2238;font:16px/1.6 system-ui,sans-serif}
main{width:100%;max-width:26rem;background:#fff;border:1px solid #dccfb7;padding:28px}h1{margin:0 0 12px;font:500 1.7rem/1.2 Georgia,serif;color:#1d2a4f}p{margin:0 0 14px;color:#4a5068}strong{color:#1a2238}ul{margin:0 0 18px;padding-left:20px;color:#4a5068}
label{display:block;font-size:.9rem;margin-bottom:6px;color:#1d2a4f}input[type=password],input[type=email]{width:100%;min-height:48px;padding:0 14px;border:1px solid #b9ab8e;font:inherit;background:#fff}
.row{display:flex;gap:10px;margin-top:18px}button{flex:1;min-height:48px;border:1px solid #1d2a4f;background:#1d2a4f;color:#fcf9f3;font:500 1rem system-ui;cursor:pointer}button.quiet{background:none;color:#1d2a4f}.bad{color:#8a1d4b}
:focus-visible{outline:2px solid #a8265d;outline-offset:2px}</style></head><body><main>${inner}</main></body></html>`;

const page = (title: string, inner: string, status = 200, headers = new Headers()) => {
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  if (!headers.has("content-security-policy")) headers.set("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  headers.set("referrer-policy", "no-referrer");
  return new Response(shell(title, inner), { status, headers });
};

export async function authorizePage(request: Request, env: Env & { OAUTH_PROVIDER: OAuthHelpers }) {
  const oauth = env.OAUTH_PROVIDER;
  try {
    if (request.method === "POST") {
      const form = await request.formData();
      const handle = String(form.get("handle") ?? "");
      if (form.get("decision") !== "approve") {
        const denied = await oauth.denyConsent(request, handle);
        return new Response(null, { status: 302, headers: denied.headers });
      }
      // Check the passcode first: a wrong one must not use up the permission page.
      let staff = await auth.currentStaff(env, request);
      if (!staff) {
        await auth.limitLogin(env, request);
        staff = await auth.staffBySecret(env, String(form.get("email") ?? ""), String(form.get("passcode") ?? ""));
      }
      const approved = await oauth.approveConsent(request, handle, { scope: ["shop", "offline_access"] });
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request, userId: staff.id, metadata: { name: staff.name }, scope: approved.request.scope, props: { staffId: staff.id },
      });
      approved.headers.set("location", redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    }

    const asked = await oauth.parseAuthRequest(request);
    const app = await oauth.describeConsent(asked);
    if (!redirectAllowed(env, app.redirectUri)) return page("Not allowed", "<h1>This app can't connect</h1><p>SAAJ's shop only connects to Gemini and Claude.</p>", 400);
    const staff = await auth.currentStaff(env, request);
    const consent = await oauth.beginConsent(asked);
    return page(
      "Connect to SAAJ",
      `<h1>Let ${escapeHtml(app.clientName)} run the SAAJ shop?</h1>
<p>Access goes to <strong>${escapeHtml(app.redirectHost)}</strong>. Continue only if you just started this yourself.</p>
<ul><li>See sarees, orders and customers' addresses</li><li>Change stock, prices, orders and payments</li><li>Change the website, posters, offers and vouchers, and close the shop (owner only)</li><li>Send emails and Instagram messages for SAAJ</li></ul>
<form method="post"><input type="hidden" name="handle" value="${escapeHtml(consent.handle)}">
${staff ? `<p>Signed in as <strong>${escapeHtml(staff.name)}</strong>.</p>` : `<label for="email">Your email</label><input id="email" name="email" type="email" autocomplete="username" autofocus><label for="passcode" style="margin-top:14px">Password</label><input id="passcode" name="passcode" type="password" autocomplete="current-password"><p style="margin:10px 0 0;font-size:.9rem">With a passcode instead, leave the email empty.</p>`}
<div class="row"><button class="quiet" name="decision" value="deny">Cancel</button><button name="decision" value="approve">Allow</button></div></form>`,
      200,
      consent.headers,
    );
  } catch (e) {
    if (e instanceof AuthorizationError && e.redirectTo) return Response.redirect(e.redirectTo, 302);
    if (e instanceof ShopError) return page("Try again", `<h1>Not connected yet</h1><p class="bad">${escapeHtml(e.message)}</p><p>Go back and try again.</p>`, e.status);
    if (e instanceof AuthorizationError || e instanceof CimdFetchError) {
      return page("Start again", `<h1>Please start again</h1><p>${escapeHtml(e instanceof AuthorizationError ? e.description : "This app could not be checked.")}</p>`, 400);
    }
    throw e;
  }
}
