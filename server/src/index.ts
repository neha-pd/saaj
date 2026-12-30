import OAuthProvider, { type OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { WorkerEntrypoint, env as settings } from "cloudflare:workers";
import { handleApi } from "./api";
import { activeStaff } from "./auth";
import { retryAlerts } from "./alerts";
import { closedPage } from "./closed";
import { syncReels } from "./instagram";
import { handleMcp } from "./mcp";
import { authorizePage, homePage, listPage, productPage, redirectAllowed, sitemap } from "./pages";
import { servePhoto } from "./photos";
import { sendWaiting } from "./outreach";
import { KEY, KEY_FILE, tellSearchEngines } from "./search-engines";
import { clearTray } from "./tray";
import { ShopError, json } from "./util";

/** Requests from Claude or Gemini, after the access token has been checked. */
export class McpHandler extends WorkerEntrypoint<AppEnv, { staffId: string }> {
  async fetch(request: Request) {
    const staff = await activeStaff(this.env, this.ctx.props.staffId);
    if (!staff) return json({ error: "This staff member no longer has access." }, 403);
    return handleMcp(request, this.env, { id: staff.id, label: `${staff.name} (by chat)`, role: staff.role });
  }
}

type AppEnv = Env & { OAUTH_PROVIDER: OAuthHelpers };

const site = {
  async fetch(request: Request, env: AppEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    // Only the live shop has an https address, so a copy on a computer is left alone.
    if (url.protocol === "http:" && env.PUBLIC_URL.startsWith("https:")) return Response.redirect(`${env.PUBLIC_URL}${url.pathname}${url.search}`, 301);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url, ctx);
      const closed = await closedPage(request, env, url);
      if (closed) return closed;
      if (url.pathname === "/") return await homePage(request, env);
      if (url.pathname === "/authorize") return await authorizePage(request, env);
      if (url.pathname.startsWith("/photos/")) return await servePhoto(request, env, url);
      if (url.pathname === "/sitemap.xml") return await sitemap(env);
      if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return Response.redirect(`${url.origin}/dashboard/`, 302);
      if (url.pathname.startsWith("/sarees/") || url.pathname.startsWith("/collections/")) return await listPage(request, env, url);
      if (url.pathname === KEY_FILE) return new Response(KEY, { headers: { "content-type": "text/plain" } });
      if (url.pathname.startsWith("/products/")) return await productPage(request, env, url);
      return await env.ASSETS.fetch(request);
    } catch (e) {
      if (e instanceof ShopError) return json({ error: e.message, code: e.code }, e.status);
      console.error(JSON.stringify({ at: `${request.method} ${url.pathname}`, error: e instanceof Error ? (e.stack ?? e.message) : String(e) }));
      return json({ error: "Something went wrong on our side. Please try again.", code: "server" }, 500);
    }
  },
};

const app = new OAuthProvider<AppEnv>({
  apiRoute: "/mcp",
  apiHandler: McpHandler,
  defaultHandler: site,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/oauth/token",
  // Gemini needs this to be listed, even though newer apps can manage without it.
  clientRegistrationEndpoint: "/oauth/register",
  clientRegistrationCallback: ({ clientMetadata }) => {
    const uris = clientMetadata.redirect_uris;
    if (!Array.isArray(uris) || !uris.every((u) => typeof u === "string" && redirectAllowed(settings as Env, u))) {
      return { code: "invalid_redirect_uri", description: "SAAJ only connects to Gemini and Claude." };
    }
  },
  scopesSupported: ["shop", "offline_access"],
  requiredScopes: ["shop"],
  resourceMetadata: { resource: `${settings.PUBLIC_URL}/mcp`, authorization_servers: [settings.PUBLIC_URL], resource_name: "SAAJ shop" },
  clientIdMetadataDocumentEnabled: true,
});

export default {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
  /** Every hour: new Instagram reels, order emails that didn't get through, news for search engines, and clearing out photos nobody used. */
  async scheduled(_event, env) {
    await Promise.all([syncReels(env), retryAlerts(env).then(() => sendWaiting(env)), tellSearchEngines(env), clearTray(env)]);
  },
} satisfies ExportedHandler<AppEnv>;
