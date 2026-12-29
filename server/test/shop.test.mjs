/**
 * End-to-end tests against the real Worker, running locally with its own throwaway
 * database (in .wrangler/test). Nothing here touches the live shop.
 *   npm test
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("..", import.meta.url));
const state = `${dir}.wrangler/test`;
const PORT = 8797;
const BASE = `http://localhost:${PORT}`;
const wrangler = `${dir}node_modules/.bin/wrangler`;
/** A stand-in for Instagram, so the sync can be tested without a real account. */
const insta = { token: "good-key-0123456789abcdef", media: [], calls: [], down: false };
const instaServer = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  insta.calls.push(url.pathname);
  const send = (status, body) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  if (insta.down) return send(500, { error: { message: "try later", code: 2 } });
  if (url.searchParams.get("access_token") !== insta.token) return send(400, { error: { message: "Session has expired", code: 190 } });
  if (url.pathname === "/me") return send(200, { user_id: "1", username: "saaj_test" });
  if (url.pathname === "/refresh_access_token") { insta.token = "renewed-key-0123456789abcd"; return send(200, { access_token: insta.token, token_type: "bearer", expires_in: 5183944 }); }
  if (url.pathname === "/me/media") {
    const from = Number(url.searchParams.get("after") ?? 0);
    const next = from + 3 < insta.media.length ? `http://localhost:${PORT + 1}/me/media?after=${from + 3}&access_token=${insta.token}` : undefined;
    return send(200, { data: insta.media.slice(from, from + 3), paging: { next } });
  }
  send(404, {});
});
/** A stand-in for Resend: keeps every email it is given. */
const post = { status: 200, mails: [] };
const postServer = createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    if (post.status === 200) post.mails.push({ key: req.headers.authorization, once: req.headers["idempotency-key"], ...JSON.parse(body) });
    res.writeHead(post.status, { "content-type": "application/json" }).end(JSON.stringify(post.status === 200 ? { id: "x" } : { message: "no" }));
  });
});
const until = async (check) => { for (let i = 0; i < 60; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error("waited too long"); };
let server;
let owner; // cookie
let staffCookie;
let ownerCode;

const call = async (method, path, { body, cookie, headers = {}, form, redirect = "manual" } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    redirect,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, headers: res.headers };
};
const cookieOf = (r) => r.headers.get("set-cookie").split(";")[0];
const ip = () => ({ "cf-connecting-ip": `10.0.${randomBytes(1)[0]}.${randomBytes(1)[0]}` });
const buyer = (items, expectedTotal, more = {}) => ({
  items, expectedTotal, name: "Asha Naik", phone: "+91 98765 43210", address: "12 Temple Road, Near Market", city: "Ponda", state: "Goa", pincode: "403401", key: randomUUID(), ...more,
});
const order = (items, total, more) => call("POST", "/api/orders", { body: buyer(items, total, more), headers: ip() });
const stockOf = async (slug) => (await call("GET", `/api/admin/sarees/${slug}`, { cookie: owner })).data.stock;

before(async () => {
  rmSync(state, { recursive: true, force: true });
  mkdirSync(`${dir}../out/saree`, { recursive: true });
  const run = (...args) => execFileSync(wrangler, args, { cwd: dir, stdio: "pipe", env: { ...process.env, CI: "1" } });
  run("d1", "migrations", "apply", "saaj", "--local", "--persist-to", state);
  writeFileSync(`${state}/seed.sql`, [
    ["one-piece", 2499, 1], ["counted", 1000, 5], ["no-price", null, null], ["racer", 500, 3],
  ].map(([slug, price, stock]) => `INSERT INTO sarees (slug,name,price,stock,photos,hidden,added,updated_at) VALUES ('${slug}','${slug} saree',${price ?? "NULL"},${stock ?? "NULL"},'[{"src":"/ig/navy-zari-buti.jpg","alt":"x","width":480,"height":640}]',0,'2026-12-01','2026-12-01');`).join("\n")
    + `\nINSERT INTO sarees (slug,name,price,stock,hidden,added,updated_at) VALUES ('secret','Hidden saree',900,2,1,'2026-12-01','2026-12-01');`);
  run("d1", "execute", "saaj", "--local", "--persist-to", state, "--file", `${state}/seed.sql`);
  await new Promise((done) => instaServer.listen(PORT + 1, done));
  await new Promise((done) => postServer.listen(PORT + 2, done));
  server = spawn(wrangler, ["dev", "--port", String(PORT), "--persist-to", state, "--var", `PUBLIC_URL:${BASE}`, "--var", `INSTAGRAM_API:http://localhost:${PORT + 1}`, "--var", `RESEND_API:http://localhost:${PORT + 2}`, "--log-level", "error"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}/api/catalogue`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The server didn't start:\n${log}`);
});
after(() => { instaServer.close(); postServer.close(); try { process.kill(-server.pid, "SIGTERM"); } catch {} });

test("first owner: needs the right setup code, works once", async () => {
  assert.equal((await call("GET", "/api/admin/session")).data.needsSetup, true);
  assert.equal((await call("POST", "/api/admin/setup", { body: { setupCode: "wrong", name: "X" }, headers: ip() })).status, 401);
  const ok = await call("POST", "/api/admin/setup", { body: { setupCode: "local-setup-code", name: "Neha" }, headers: ip() });
  assert.equal(ok.status, 201);
  assert.match(ok.data.passcode, /^([0-9A-Z]{4}-){4}[0-9A-Z]{4}$/);
  assert.match(ok.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/);
  owner = cookieOf(ok);
  ownerCode = ok.data.passcode;
  assert.equal((await call("POST", "/api/admin/setup", { body: { setupCode: "local-setup-code", name: "Thief" }, headers: ip() })).status, 409);
});

test("sign-in: wrong codes fail, typing is forgiving, signing out works", async () => {
  assert.equal((await call("POST", "/api/admin/session", { body: { passcode: "AAAA-AAAA-AAAA-AAAA-AAAA" }, headers: ip() })).status, 401);
  const ok = await call("POST", "/api/admin/session", { body: { passcode: ` ${ownerCode.toLowerCase().replaceAll("-", " ")} ` }, headers: ip() });
  assert.equal(ok.status, 200);
  const cookie = cookieOf(ok);
  assert.equal((await call("GET", "/api/admin/summary", { cookie })).status, 200);
  await call("DELETE", "/api/admin/session", { cookie });
  assert.equal((await call("GET", "/api/admin/summary", { cookie })).status, 401);
});

test("guessing passcodes gets slowed down", async () => {
  const headers = ip();
  const codes = [];
  for (let i = 0; i < 14; i++) codes.push((await call("POST", "/api/admin/session", { body: { passcode: `guess-${i}` }, headers })).status);
  assert.ok(codes.includes(429), codes.join());
});

test("the dashboard API is closed to everyone else", async () => {
  for (const [m, p] of [["GET", "summary"], ["GET", "orders"], ["GET", "sarees"], ["GET", "subscribers"], ["GET", "staff"], ["POST", "sarees"], ["DELETE", "sarees/counted"], ["PATCH", "settings"]]) {
    assert.equal((await call(m, `/api/admin/${p}`, { body: m === "GET" || m === "DELETE" ? undefined : {} })).status, 401, `${m} ${p}`);
  }
  assert.equal((await call("POST", "/api/admin/sarees", { cookie: owner, body: { name: "x" }, headers: { origin: "https://evil.example" } })).status, 403);
});

test("staff can run orders but not owner things", async () => {
  const added = await call("POST", "/api/admin/staff", { cookie: owner, body: { name: "Ravi" } });
  assert.equal(added.status, 201);
  staffCookie = cookieOf(await call("POST", "/api/admin/session", { body: { passcode: added.data.passcode }, headers: ip() }));
  assert.equal((await call("GET", "/api/admin/orders", { cookie: staffCookie })).status, 200);
  for (const [m, p, body] of [["GET", "staff"], ["DELETE", "sarees/counted"], ["PATCH", "settings", { ordersOpen: false }], ["POST", "staff", { name: "Y", role: "owner" }]]) {
    assert.equal((await call(m, `/api/admin/${p}`, { cookie: staffCookie, body })).status, 403, `${m} ${p}`);
  }
});

test("catalogue: hidden sarees and private fields stay out", async () => {
  const { data } = await call("GET", "/api/catalogue");
  assert.deepEqual(data.products.map((p) => p.slug).sort(), ["counted", "no-price", "one-piece", "racer"]);
  assert.equal(data.products.find((p) => p.slug === "one-piece").left, 1);
  assert.equal(data.products.find((p) => p.slug === "no-price").left, null);
});

test("order form: bad details are refused with a clear message", async () => {
  const items = [{ slug: "counted", qty: 1 }];
  const cases = [[{ phone: "12345" }, /10-digit/], [{ pincode: "4034" }, /PIN/], [{ name: "" }, /name/], [{ address: "x" }, /address/], [{ email: "nope" }, /email/], [{ items: [] }, /empty/], [{ items: [{ slug: "counted", qty: -2 }] }, /qty/], [{ items: [{ slug: "counted", qty: 99 }] }, /qty/]];
  for (const [change, want] of cases) {
    const r = await order(items, 1000, change);
    assert.equal(r.status, 400, JSON.stringify(change));
    assert.match(r.data.error, want);
  }
  assert.equal((await order([{ slug: "secret", qty: 1 }], 900)).status, 409);
  assert.equal((await order([{ slug: "nope", qty: 1 }], 900)).status, 409);
  assert.equal(await stockOf("counted"), 5);
});

test("the price comes from the shop, never from the browser", async () => {
  const r = await order([{ slug: "counted", qty: 1, price: 1 }], 1);
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "price_changed");
  assert.equal(await stockOf("counted"), 5);
});

test("whole journey: order, collect offline, ship, deliver", async () => {
  const placed = await order([{ slug: "counted", qty: 2 }], 2000);
  assert.equal(placed.status, 201);
  assert.equal(placed.data.number, "SAAJ-1001");
  assert.equal(await stockOf("counted"), 3);

  const mine = (await call("GET", `/api/orders/${placed.data.id}`)).data;
  assert.equal(mine.total, 2000);
  assert.equal(mine.payment, "unpaid");
  const shown = JSON.stringify(mine);
  assert.ok(!shown.includes("9876543210") && !shown.includes("Temple Road") && !shown.includes("events"));
  assert.equal((await call("GET", "/api/orders/SAAJ-1001")).status, 404, "order numbers must not open orders");
  assert.equal((await call("GET", "/api/orders/1001")).status, 404);

  const at = (action, body, cookie = staffCookie) => call("POST", `/api/admin/orders/SAAJ-1001/${action}`, { cookie, body });
  assert.equal((await at("status", { status: "shipped" })).data.code, "unpaid");
  assert.equal((await at("amounts", { shipping: 100, discount: 50 })).data.total, 2050);
  assert.equal((await at("payments", { amount: 5000, method: "upi" })).data.code, "too_much");
  const part = await at("payments", { amount: 1000, method: "upi", reference: "412345678901" });
  assert.deepEqual([part.data.payment, part.data.due, part.data.status], ["part_paid", 1050, "new"]);
  assert.equal((await at("payments", { amount: 1050, method: "cash", paidBefore: 0 })).data.code, "changed", "a stale screen can't record twice");
  const full = await at("payments", { amount: 1050, method: "cash", paidBefore: 1000 });
  assert.deepEqual([full.data.payment, full.data.due, full.data.status], ["paid", 0, "confirmed"]);
  assert.equal((await call("GET", "/api/admin/orders?queue=ship", { cookie: owner })).data.orders[0].number, "SAAJ-1001");
  const sent = await at("status", { status: "shipped", courier: "India Post", tracking: "EG123" });
  assert.equal(sent.data.tracking, "EG123");
  assert.equal((await call("GET", `/api/orders/${placed.data.id}`)).data.tracking, "EG123");
  assert.equal((await at("status", { status: "delivered" })).data.status, "delivered");
  assert.equal((await at("status", { status: "cancelled" })).status, 409);
  assert.ok(sent.data.events.some((e) => e.who === "Ravi" && /₹1,050/.test(e.what)));
});

test("an order with no price yet waits for one", async () => {
  const r = await order([{ slug: "no-price", qty: 1 }], null);
  assert.equal(r.status, 201);
  const o = (await call("GET", `/api/admin/orders/${r.data.id}`, { cookie: owner })).data;
  assert.equal(o.payment, "price_needed");
  assert.equal((await call("POST", `/api/admin/orders/${o.id}/payments`, { cookie: owner, body: { amount: 500, method: "upi" } })).data.code, "price_needed");
  const priced = await call("POST", `/api/admin/orders/${o.id}/amounts`, { cookie: owner, body: { prices: [{ itemId: o.items[0].id, price: 3200 }] } });
  assert.deepEqual([priced.data.total, priced.data.payment], [3200, "unpaid"]);
});

test("a double tap makes one order", async () => {
  const key = randomUUID();
  const [a, b] = await Promise.all([order([{ slug: "counted", qty: 1 }], 1000, { key }), order([{ slug: "counted", qty: 1 }], 1000, { key })]);
  assert.equal(a.data.id, b.data.id);
  assert.equal(await stockOf("counted"), 2);
});

test("eight people race for three pieces: exactly three win", async () => {
  const all = await Promise.all(Array.from({ length: 8 }, () => order([{ slug: "racer", qty: 1 }], 500)));
  assert.equal(all.filter((r) => r.status === 201).length, 3, all.map((r) => r.status).join());
  assert.ok(all.filter((r) => r.status !== 201).every((r) => r.status === 409 && r.data.code === "sold_out"));
  assert.equal(await stockOf("racer"), 0);
  assert.equal(new Set(all.filter((r) => r.status === 201).map((r) => r.data.number)).size, 3);
});

test("a half-failed order takes nothing", async () => {
  const r = await order([{ slug: "counted", qty: 1 }, { slug: "one-piece", qty: 2 }], 5998);
  assert.equal(r.status, 409);
  assert.equal(await stockOf("counted"), 2);
  assert.equal(await stockOf("one-piece"), 1);
});

test("cancelling puts stock back once, and refunds are tracked", async () => {
  const r = await order([{ slug: "one-piece", qty: 1 }], 2499);
  assert.equal(await stockOf("one-piece"), 0);
  const at = (action, body) => call("POST", `/api/admin/orders/${r.data.id}/${action}`, { cookie: owner, body });
  await at("payments", { amount: 2499, method: "bank" });
  await Promise.all(Array.from({ length: 12 }, () => at("status", { status: "cancelled" })));
  assert.equal(await stockOf("one-piece"), 1);
  assert.equal((await call("GET", "/api/admin/summary", { cookie: owner })).data.refundsDue, 1);
  assert.equal((await at("payments", { amount: 100, method: "upi" })).status, 409);
  assert.equal((await at("payments", { amount: -9999, method: "upi" })).status, 400);
  assert.equal((await at("payments", { amount: -2499, method: "upi" })).data.paid, 0);
  assert.equal((await call("GET", "/api/admin/summary", { cookie: owner })).data.refundsDue, 0);
});

test("search finds by name, phone, order number and saree, and is safe with odd characters", async () => {
  const find = async (s) => (await call("GET", `/api/admin/orders?search=${encodeURIComponent(s)}`, { cookie: owner })).data.orders;
  assert.ok((await find("asha")).length > 0);
  assert.ok((await find("98765 43210")).length > 0);
  assert.deepEqual((await find("SAAJ-1001")).map((o) => o.number), ["SAAJ-1001"]);
  assert.ok((await find("racer")).length === 3);
  assert.equal((await find("%")).length, 0);
  assert.equal((await find("' OR 1=1 --")).length, 0);
});

test("pausing orders closes the website checkout only", async () => {
  await call("PATCH", "/api/admin/settings", { cookie: owner, body: { ordersOpen: false } });
  assert.equal((await order([{ slug: "counted", qty: 1 }], 1000)).status, 503);
  const byStaff = await call("POST", "/api/admin/orders", { cookie: staffCookie, body: { items: [{ slug: "counted", qty: 1, price: 900 }], name: "Insta buyer", phone: "9123456789" } });
  assert.deepEqual([byStaff.status, byStaff.data.total, byStaff.data.source], [201, 900, "staff"]);
  await call("PATCH", "/api/admin/settings", { cookie: owner, body: { ordersOpen: true } });
});

const png = (n = 0) => new File([Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(64, n)])], "p.png", { type: "image/png" });
const photoForm = (file = png()) => { const f = new FormData(); f.set("full", file); f.set("small", png(1)); f.set("width", "1200"); f.set("height", "1600"); f.set("alt", "Front"); return f; };

test("new saree: hidden until it has a photo, then goes live through the upload link", async () => {
  const made = await call("POST", "/api/admin/sarees", { cookie: staffCookie, body: { name: "Kumkum Red & Gold", price: 2499, stock: 5, hidden: false } });
  assert.deepEqual([made.data.slug, made.data.hidden], ["kumkum-red-and-gold", true]);
  assert.equal((await call("POST", "/api/admin/sarees", { cookie: staffCookie, body: { name: "Kumkum Red & Gold" } })).data.slug, "kumkum-red-and-gold-2");
  assert.equal((await call("PATCH", `/api/admin/sarees/${made.data.slug}`, { cookie: staffCookie, body: { hidden: false } })).data.code, "needs_photo");

  const link = new URL((await call("POST", `/api/admin/sarees/${made.data.slug}/upload-link`, { cookie: staffCookie, body: {} })).data.url);
  const t = link.searchParams.get("t");
  assert.equal((await call("GET", "/api/upload?t=wrong")).status, 403);
  const bad = photoForm(new File(["<script>alert(1)</script>"], "x.png", { type: "image/png" }));
  assert.equal((await call("POST", `/api/upload?t=${t}`, { form: bad })).status, 400);
  await Promise.all([0, 1, 2].map(() => call("POST", `/api/upload?t=${t}`, { form: photoForm() })));
  const view = (await call("GET", `/api/upload?t=${t}`)).data;
  assert.equal(view.photos.length, 3, "photos sent together must all be kept");
  const img = await fetch(BASE + view.photos[0].src);
  assert.equal(img.headers.get("content-type"), "image/png");
  assert.equal((await call("PUT", `/api/upload?t=${t}`)).data.hidden, false);
  assert.ok((await call("GET", "/api/catalogue")).data.products.some((p) => p.slug === made.data.slug));
});

test("newsletter sign-ups are really saved", async () => {
  assert.equal((await call("POST", "/api/subscribe", { body: { email: "nope" }, headers: ip() })).status, 400);
  await call("POST", "/api/subscribe", { body: { email: "Fan@Example.com" }, headers: ip() });
  await call("POST", "/api/subscribe", { body: { email: "fan@example.com" }, headers: ip() });
  assert.deepEqual((await call("GET", "/api/admin/subscribers", { cookie: owner })).data.map((s) => s.email), ["fan@example.com"]);
});

test("Gemini: discovery, sign-in with a passcode, tools, and cut-off when staff leave", async () => {
  const unauth = await call("POST", "/mcp", { body: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  assert.equal(unauth.status, 401);
  assert.match(unauth.headers.get("www-authenticate"), /resource_metadata/);
  const meta = (await call("GET", "/.well-known/oauth-authorization-server")).data;
  assert.ok(meta.registration_endpoint && meta.authorization_endpoint && meta.token_endpoint);
  assert.ok(meta.response_types_supported.includes("code") && meta.code_challenge_methods_supported.includes("S256"));

  const register = (uri) => call("POST", "/oauth/register", { body: { client_name: "Gemini", redirect_uris: [uri], token_endpoint_auth_method: "none" } });
  assert.equal((await register("https://evil.example/cb")).status, 400);
  assert.equal((await register("https://oauth-redirect.googleusercontent.com.evil.example/r/x")).status, 400);
  const redirect = "https://oauth-redirect.googleusercontent.com/r/saaj-test";
  const client = (await register(redirect)).data;
  assert.ok(client.client_id);

  const person = (await call("POST", "/api/admin/staff", { cookie: owner, body: { name: "Meena" } })).data;
  const verifier = randomBytes(32).toString("base64url");
  const ask = `/authorize?${new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: redirect, state: "s1", scope: "shop offline_access", resource: `${BASE}/mcp`, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" })}`;
  const page = await call("GET", ask);
  assert.equal(page.status, 200);
  assert.match(page.data, /oauth-redirect\.googleusercontent\.com/);
  const handle = /name="handle" value="([^"]+)"/.exec(page.data)[1];
  const jar = page.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const submit = (passcode) => call("POST", ask, { cookie: jar, form: new URLSearchParams({ handle, passcode, decision: "approve" }), headers: ip() });
  assert.equal((await submit("WRONG")).status, 401);
  const done = await submit(person.passcode);
  assert.equal(done.status, 302, typeof done.data === "string" ? done.data.slice(-400) : "");
  const back = new URL(done.headers.get("location"));
  assert.equal(back.origin + back.pathname, redirect);
  assert.equal(back.searchParams.get("state"), "s1");

  const tokens = (await call("POST", "/oauth/token", { form: new URLSearchParams({ grant_type: "authorization_code", code: back.searchParams.get("code"), redirect_uri: redirect, client_id: client.client_id, code_verifier: verifier, resource: `${BASE}/mcp` }) })).data;
  assert.ok(tokens.access_token && tokens.refresh_token, JSON.stringify(tokens));

  let id = 0;
  const mcp = (method, params, token = tokens.access_token) =>
    call("POST", "/mcp", { body: { jsonrpc: "2.0", id: ++id, method, params }, headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream" } });
  const init = await mcp("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(init.data.result.serverInfo.name, "SAAJ shop");
  const { tools } = (await mcp("tools/list", {})).data.result;
  assert.ok(tools.length >= 14);
  assert.ok(tools.every((t) => typeof t.annotations.readOnlyHint === "boolean"), "Gemini asks before changes only if tools say so");
  const use = async (name, args) => { const r = (await mcp("tools/call", { name, arguments: args })).data.result; return { bad: r.isError === true, text: r.content[0].text }; };
  assert.match((await use("find_sarees", { search: "racer" })).text, /racer/);
  const added = JSON.parse((await use("add_saree", { name: "Gemini Test Saree", price: 1500, stock: 2 })).text);
  assert.equal(added.added.onSite, false);
  assert.match(added.uploadLink, /\/upload\/\?t=/);
  assert.match((await use("set_stock", { saree: "gemini-test-saree", stock: 7 })).text, /"stock":7/);
  assert.equal((await use("set_stock", { saree: "gemini-test-saree", stock: -1 })).bad, true);
  assert.equal((await use("record_payment", { order: "SAAJ-9999", amount: 5, method: "upi" })).bad, true);
  const seen = await use("get_order", { order: "SAAJ-1001" });
  assert.match(seen.text, /Temple Road/);
  assert.ok(!/"id":"[\w-]{20,}"/.test(seen.text), "the customer's private link isn't shared with Gemini");
  await use("add_order_note", { order: "SAAJ-1001", note: "Called her" });
  assert.ok((await call("GET", "/api/admin/orders/SAAJ-1001", { cookie: owner })).data.events.some((e) => e.who === "Meena (via Gemini)"));

  const fresh = (await call("POST", "/oauth/token", { form: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: client.client_id }) })).data;
  assert.equal((await mcp("tools/list", {}, fresh.access_token)).status, 200, "stays connected");
  await call("DELETE", `/api/admin/staff/${person.id}`, { cookie: owner });
  assert.equal((await mcp("tools/list", {}, fresh.access_token)).status, 403, "removed staff lose Gemini access at once");
});

test("Instagram: reels arrive by hashtag, song reels stay silent, deleted ones leave, expired keys are reported", async () => {
  const reel = (n, caption, more = {}) => ({ id: String(100 + n), caption, media_type: "VIDEO", media_url: `https://cdn.example/v${n}.mp4`, thumbnail_url: `https://cdn.example/c${n}.jpg`, permalink: `https://www.instagram.com/reel/CODE${n}/`, timestamp: `2026-12-${10 + n}T10:00:00+0000`, ...more });
  const admin = (method, body, cookie = owner) => call(method, "/api/admin/instagram", { cookie, body });
  const site = async () => (await call("GET", "/api/reels")).data;
  insta.media = [
    reel(5, "Our stall today!\n#SAAJ #Exhibition #goa"),
    reel(4, "She loved it 💛 #reviews", { media_url: undefined }), // uses a song: Instagram keeps the video back
    reel(3, "Just a reel with no tag"),
    { id: "900", caption: "A photo #review", media_type: "IMAGE", permalink: "https://www.instagram.com/p/PHOTO/", timestamp: "2026-12-12T10:00:00+0000" },
    reel(1, "<script>alert(1)</script> lovely #review"),
  ];
  assert.deepEqual((await site()).reels, []);
  assert.equal((await admin("PUT", { token: insta.token }, staffCookie)).status, 403, "only the owner connects");
  assert.equal((await admin("PUT", { token: "wrong-key-0123456789abcdef" })).data.code, "bad_token");
  const on = await admin("PUT", { token: insta.token });
  assert.deepEqual([on.data.connected, on.data.username, on.data.reels.length], [true, "saaj_test", 4]);
  assert.ok(!JSON.stringify(on.data).includes(insta.token), "the key is never sent back");

  const shown = await site();
  assert.deepEqual(shown.reels.map((r) => [r.code, r.tags.join()]), [["CODE5", "exhibition"], ["CODE4", "review"], ["CODE1", "review"]]);
  assert.deepEqual(shown.groups.map((g) => g.label), ["Reviews", "Exhibitions"]);
  assert.deepEqual([shown.reels[0].title, shown.reels[1].title], ["Our stall today!", "She loved it 💛"]);
  assert.equal(shown.reels[1].video, undefined, "a song reel has no video");
  const go = await call("GET", shown.reels[0].video);
  assert.deepEqual([go.status, go.headers.get("location")], [302, "https://cdn.example/v5.mp4"]);
  assert.equal((await call("GET", "/api/reels/104/video")).status, 404);

  // Staff add the song reel's video themselves.
  const film = (bytes) => { const f = new FormData(); f.set("video", new File([bytes], "r.mp4", { type: "video/mp4" })); return f; };
  assert.equal((await call("POST", "/api/admin/reels/104/video", { cookie: staffCookie, form: film(Buffer.from("not a video at all")) })).status, 400);
  await call("POST", "/api/admin/reels/104/video", { cookie: staffCookie, form: film(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypmp42"), Buffer.alloc(988, 7)])) });
  const mine = (await site()).reels[1];
  assert.equal(mine.silent, true);
  const part = await fetch(BASE + mine.video, { headers: { range: "bytes=0-1" } });
  assert.deepEqual([part.status, part.headers.get("content-range"), (await part.arrayBuffer()).byteLength], [206, "bytes 0-1/1000", 2], "iPhones need this to play a video");

  await call("PATCH", "/api/admin/reels/105", { cookie: staffCookie, body: { hidden: true } });
  insta.media = insta.media.filter((m) => m.id !== "101");
  await admin("POST");
  assert.deepEqual((await site()).reels.map((r) => r.code), ["CODE4"], "hidden stays hidden, deleted leaves");
  assert.equal((await site()).reels[0].silent, true, "an uploaded video survives the next check");
  assert.equal((await admin("PATCH", { groups: [{ tag: "#Goa", label: "In Goa" }] }, staffCookie)).data.groups[0].tag, "goa");
  assert.equal((await admin("PATCH", { groups: [{ tag: "a b!", label: "x" }] })).status, 400);

  insta.down = true;
  assert.match((await admin("POST")).data.error, /tried again/);
  insta.down = false;
  const old = insta.token;
  insta.token = "changed-on-instagram-000000";
  const lost = (await admin("POST")).data;
  assert.match(lost.error, /Connect Instagram again/);
  assert.equal(lost.reels.length, 3, "an outage never empties the site");
  insta.token = old;
  await call("DELETE", "/api/admin/instagram", { cookie: owner });
  assert.deepEqual([(await admin("GET")).data.connected, (await site()).reels.length], [false, 0]);
});

test("order email: sent once with the exact order, retried when Resend is down, never blocks the customer", async () => {
  const alerts = (method, body, cookie = owner) => call(method, "/api/admin/alerts", { cookie, body });
  const key = "re_test_0123456789";
  assert.equal((await alerts("PUT", { key, to: ["saaj@example.com"] }, staffCookie)).status, 403);
  assert.equal((await alerts("PUT", { key: "nope", to: ["saaj@example.com"] })).status, 400);
  post.status = 403;
  assert.match((await alerts("PUT", { key, to: ["other@example.com"] })).data.error, /only sends to the email address/);
  assert.equal((await alerts("GET")).data.connected, false, "a key that doesn't work isn't saved");
  post.status = 200;
  const on = await alerts("PUT", { key, to: ["saaj@example.com"] });
  assert.equal(on.data.connected, true);
  assert.ok(!JSON.stringify(on.data).includes(key));
  assert.equal(post.mails.length, 1, "a test email proves it works");

  await call("PATCH", "/api/admin/sarees/counted", { cookie: owner, body: { stock: 10 } });
  const placed = await order([{ slug: "counted", qty: 2 }], 2000, { name: "Asha <b>Naik</b>", note: "Gift wrap & card" });
  assert.equal(placed.status, 201);
  const mail = await until(() => post.mails[1]);
  assert.deepEqual([mail.to, mail.key, mail.once], [["saaj@example.com"], `Bearer ${key}`, `new-order/${placed.data.id}`]);
  assert.match(mail.subject, new RegExp(`${placed.data.number}.*₹2,000`));
  for (const want of ["counted saree × 2", "₹2,000", "9876543210", "12 Temple Road", "403401", "Gift wrap & card", `/dashboard/?order=${placed.data.number}`, "https://wa.me/919876543210"]) assert.ok(mail.text.includes(want), want);
  assert.ok(mail.html.includes("Asha &#60;b&#62;Naik") && !mail.html.includes("<b>Naik"), "a customer can't put code in the email");
  await until(async () => (await call("GET", `/api/admin/orders/${placed.data.id}`, { cookie: owner })).data.alert === "sent");
  assert.equal(await stockOf("counted"), 8, "stock is held at once");

  post.status = 500;
  const late = await order([{ slug: "counted", qty: 1 }], 1000);
  assert.equal(late.status, 201, "the customer's order goes through anyway");
  await until(async () => /tried again/.test((await alerts("GET")).data.error));
  post.status = 200;
  await fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=17+*+*+*+*`);
  await until(() => post.mails.some((m) => m.once === `new-order/${late.data.id}`));
  await fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=17+*+*+*+*`);
  assert.equal(post.mails.filter((m) => m.once === `new-order/${late.data.id}`).length, 1, "only once");
  await call("POST", "/api/admin/orders", { cookie: owner, body: { items: [{ slug: "counted", qty: 1 }], name: "Stall buyer", phone: "9123456789" } });
  assert.equal((await alerts("DELETE")).data.connected, false);
  assert.equal(post.mails.length, 3, "orders staff add themselves send no email");
});

test("website controls: first screen, pictures, exhibitions and popups", async () => {
  const admin = (method, path, body, cookie = staffCookie) => call(method, `/api/admin/${path}`, { cookie, body });
  const site = async () => (await call("GET", "/api/catalogue")).data.site;
  assert.equal((await call("PATCH", "/api/admin/site", { body: { hero: {} } })).status, 401);
  assert.equal((await admin("PATCH", "site", { hero: { buttonLink: "javascript:alert(1)" } })).status, 400);
  assert.equal((await admin("PATCH", "site", { hero: { photoPhone: "https://evil.example/x.jpg" } })).status, 400);
  assert.equal((await admin("PATCH", "site", { pictures: { nonsense: "/ig/a.jpg" } })).status, 400);
  const up = await call("POST", "/api/admin/site-photos", { cookie: staffCookie, form: photoForm() });
  assert.equal(up.status, 201);
  await admin("PATCH", "site", { hero: { title: "Sankranti </script><b>sarees", photoPhone: up.data.src }, pictures: { "festive-edit": up.data.src } });
  await admin("PATCH", "site", { hero: { accent: "are here" } });
  const now = await site();
  assert.deepEqual([now.hero.title, now.hero.accent, now.hero.photoPhone, now.pictures["festive-edit"]], ["Sankranti </script><b>sarees", "are here", up.data.src, up.data.src]);
  const home = (await call("GET", "/")).data;
  if (home.includes("data-hero")) {
    assert.ok(home.includes("Sankranti &lt;/script&gt;&lt;b&gt;sarees") && home.includes(`${up.data.src}?w=`), "written into the page itself");
    assert.ok(!home.includes("</script><b>sarees"), "typed text can't become code");
  }
  await admin("PATCH", "site", { hero: { title: "", accent: "", photoPhone: "" }, pictures: { "festive-edit": "" } });
  assert.deepEqual((await site()).pictures, {});

  const day = (n) => new Date(Date.now() + 330 * 60000 + n * 86400000).toISOString().slice(0, 10);
  const add = (more) => admin("POST", "notices", { title: "Expo", inPopup: true, inBar: false, inHome: true, active: true, ...more });
  assert.equal((await admin("POST", "notices", { title: "" })).status, 400);
  assert.equal((await add({ startsOn: day(3), endsOn: day(1) })).status, 400);
  assert.equal((await add({ buttonLabel: "Go" })).status, 400);
  assert.equal((await add({ buttonLabel: "Go", buttonLink: "http://plain.example" })).status, 400);
  await add({ title: "Ends today", endsOn: day(0), place: "Ponda" });
  await add({ title: "Finished", endsOn: day(-1) });
  const list = (await add({ title: "Always" })).data;
  assert.deepEqual(list.map((n) => [n.title, n.over]).sort(), [["Always", false], ["Ends today", false], ["Finished", true]]);
  assert.deepEqual((await site()).notices.map((n) => n.title).sort(), ["Always", "Ends today"], "past ones leave by themselves");
  await admin("PATCH", `notices/${list.find((n) => n.title === "Always").id}`, { active: false });
  assert.deepEqual((await site()).notices.map((n) => n.title), ["Ends today"]);
  for (const n of list) await admin("DELETE", `notices/${n.id}`);
  assert.deepEqual((await site()).notices, []);
});

test("unknown pages and hidden sarees give 404, old admin goes to the dashboard", async () => {
  assert.equal((await call("GET", "/api/nope")).status, 404);
  assert.equal((await call("GET", "/products/secret/")).status, 404);
  assert.equal((await call("GET", "/photos/../../etc")).status, 404);
  assert.match((await call("GET", "/admin/")).headers.get("location"), /\/dashboard\/$/);
  assert.match((await call("GET", "/sitemap.xml")).data, /products\/counted\//);
});
