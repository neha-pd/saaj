/**
 * End-to-end tests against the real Worker, running locally with its own throwaway
 * database (in .wrangler/test). Nothing here touches the live shop.
 *   npm test
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, createSign, generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const dir = fileURLToPath(new URL("..", import.meta.url));
const state = `${dir}.wrangler/test`;
const PORT = 8797;
const BASE = `http://localhost:${PORT}`;
const wrangler = `${dir}node_modules/.bin/wrangler`;
/** A stand-in for Instagram, so the sync can be tested without a real account. */
const insta = { token: "good-key-0123456789abcdef", media: [], calls: [], down: false, chats: [], sent: [] };
const instaServer = createServer(async (req, res) => {
  let sent = "";
  for await (const part of req) sent += part;
  const url = new URL(req.url, "http://localhost");
  insta.calls.push(url.pathname);
  const send = (status, body) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  if (insta.down) return send(500, { error: { message: "try later", code: 2 } });
  if (url.searchParams.get("access_token") !== insta.token) return send(400, { error: { message: "Session has expired", code: 190 } });
  if (url.pathname.startsWith("/fb/") !== insta.token.startsWith("EAA")) return send(400, { error: { message: "Invalid OAuth access token", code: 190 } });
  if (url.pathname === "/fb/me/assigned_instagram_accounts") return send(200, { data: insta.shared });
  if (url.pathname === "/fb/178414/conversations") return send(200, { data: insta.chats.map((c) => ({ ...c, messages: { data: c.messages.data.slice(0, 1) } })) });
  if (url.pathname === "/fb/178414/messages" && req.method === "POST") { insta.sent.push(JSON.parse(sent)); insta.chats[0].messages.data.unshift({ id: "m9", message: JSON.parse(sent).message.text, from: { id: "178414", username: "saaj_unified" }, created_time: new Date().toISOString() }); return send(200, { message_id: "m9" }); }
  if (url.pathname.startsWith("/fb/chat-")) return send(200, insta.chats.find((c) => url.pathname === `/fb/${c.id}`) ?? {});
  if (url.pathname === "/fb/178414") return send(200, { id: "178414", username: "saaj_unified" });
  if (url.pathname === "/fb/178414/media") return send(200, { data: insta.media.slice(0, 2), paging: {} });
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
/** A stand-in for Cloudflare's browser: opens the poster link and sends a picture back, as the /poster/ page does. */
const drawer = { status: 200, plans: [] };
const drawServer = createServer(async (req, res) => {
  const link = new URL(new URL(req.url, "http://localhost").searchParams.get("url"));
  const tray = `${BASE}/api/tray?t=${link.searchParams.get("t")}`;
  drawer.plans.push((await (await fetch(tray)).json()).poster);
  if (drawer.status === 200) await fetch(tray, { method: "POST", body: lookForm("Poster") });
  res.writeHead(drawer.status).end("{}");
});
/** A real 600 x 400 picture, all rani pink. */
const realPicture = (() => {
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(8); out.writeUInt32BE(data.length); out.writeUInt32BE(crc32(b), 4); return Buffer.concat([out.subarray(0, 4), b, out.subarray(4)]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(600); head.writeUInt32BE(400, 4); head.set([8, 2], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(1800, Buffer.from([160, 16, 80]))]);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(Array(400).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
})();
/** Stand-ins for Google's public keys and for Cloudflare's AI. */
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googleToken = (claims, key = google.privateKey) => {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const text = `${part({ alg: "RS256", kid: "k1" })}.${part({ iss: "https://accounts.google.com", aud: "shop-1.apps.googleusercontent.com", exp: Date.now() / 1000 + 600, sub: "g-1", email: "meera@example.com", email_verified: true, name: "Meera Desai", ...claims })}`;
  return `${text}.${createSign("RSA-SHA256").update(text).sign(key).toString("base64url")}`;
};
const ai = { status: 200, asked: [], looked: [], sees: "" };
const helpServer = createServer((req, res) => {
  const chunks = [];
  req.on("data", (d) => chunks.push(d));
  req.on("end", () => {
    const send = (code, body) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (req.url === "/picture.png") return res.writeHead(200, { "content-type": "image/png" }).end(realPicture);
    if (req.url === "/page") return res.writeHead(200, { "content-type": "text/html" }).end("<p>hello</p>");
    if (req.url === "/keys") return send(200, { keys: [{ ...google.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }] });
    if (req.url === "/ai/colours") {
      const asked = JSON.parse(Buffer.concat(chunks).toString());
      ai.looked.push(asked.messages[0].content[1].image_url.url.slice(0, 30));
      return ai.sees ? send(200, { choices: [{ message: { content: ai.sees } }] }) : send(500, {});
    }
    ai.asked.push(Buffer.concat(chunks).toString("latin1"));
    send(ai.status, ai.status === 200 ? { image: Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(50)]).toString("base64") } : {});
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
  await new Promise((done) => helpServer.listen(PORT + 3, done));
  await new Promise((done) => drawServer.listen(PORT + 4, done));
  server = spawn(wrangler, ["dev", "--local", "--local-upstream", `localhost:${PORT}`, "--port", String(PORT), "--persist-to", state, "--var", `PUBLIC_URL:${BASE}`, "--var", `INSTAGRAM_API:http://localhost:${PORT + 1}`, "--var", `FACEBOOK_API:http://localhost:${PORT + 1}/fb`, "--var", `RESEND_API:http://localhost:${PORT + 2}`, "--var", `GOOGLE_KEYS:http://localhost:${PORT + 3}/keys`, "--var", `AI_STANDIN:http://localhost:${PORT + 3}/ai`, "--var", `BROWSER_STANDIN:http://localhost:${PORT + 4}/`, "--log-level", "error"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}/api/catalogue`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The server didn't start:\n${log}`);
});
after(() => { instaServer.close(); postServer.close(); helpServer.close(); drawServer.close(); try { process.kill(-server.pid, "SIGTERM"); } catch {} });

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

test("password: sign-in, a one-time reset link, and no hint about who has an account", async () => {
  const login = (email, password) => call("POST", "/api/admin/session", { body: { email, password }, headers: ip() });
  const mine = (body) => call("PUT", "/api/admin/sign-in", { cookie: owner, body });
  assert.equal((await mine({ email: "neha@example.com", password: "short" })).status, 400);
  assert.equal((await mine({ email: "neha@example.com", password: "aaaaaaaaaaaa" })).status, 400);
  const saved = await mine({ email: "Neha@Example.com", password: "marigold-loom-42" });
  assert.equal(saved.status, 200);
  owner = cookieOf(saved); // every other device was signed out
  assert.equal((await login("neha@example.com", "marigold-loom-42")).status, 200);
  const wrong = await login("neha@example.com", "marigold-loom-43");
  const nobody = await login("nobody@example.com", "marigold-loom-42");
  assert.deepEqual([wrong.status, wrong.data], [nobody.status, nobody.data]);
  assert.equal((await login("", "x")).status, 401);

  const forgot = (email) => call("POST", "/api/admin/forgot", { body: { email }, headers: ip() });
  assert.equal((await forgot("neha@example.com")).data.code, "no_mail");
  await call("PUT", "/api/admin/alerts", { cookie: owner, body: { key: "re_test_0123456789", to: ["saaj@example.com"] } });
  post.mails.length = 0;
  const known = await forgot("neha@example.com"), unknown = await forgot("nobody@example.com");
  assert.deepEqual([known.status, known.data], [unknown.status, unknown.data]);
  const mail = await until(() => post.mails[0]);
  await forgot("neha@example.com");
  await new Promise((done) => setTimeout(done, 300));
  assert.deepEqual([post.mails.length, mail.to], [1, ["neha@example.com"]], "one email, to the right person");
  const token = new URL(/https?:\S+reset=\S+/.exec(mail.text)[0]).searchParams.get("reset");
  const reset = (t, password) => call("POST", "/api/admin/reset", { body: { token: t, password }, headers: ip() });
  assert.equal((await reset(`${token}x`, "new-saree-shop-7")).data.code, "expired");
  const twice = await Promise.all([reset(token, "new-saree-shop-7"), reset(token, "thief-password-9")]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 400], "the link works once, even when opened twice at the same moment");
  const won = twice.find((r) => r.status === 200);
  assert.equal((await call("GET", "/api/admin/summary", { cookie: owner })).status, 401, "old devices are signed out");
  owner = cookieOf(won);
  assert.equal((await login("neha@example.com", "marigold-loom-42")).status, 401);
  const invited = await call("POST", "/api/admin/staff", { cookie: owner, body: { name: "Kiran", email: "kiran@example.com" } });
  assert.equal(invited.data.invited, true);
  assert.match(post.mails.at(-1).text, /choose your password/);
  assert.equal((await call("POST", "/api/admin/staff", { cookie: owner, body: { name: "Copy", email: "kiran@example.com" } })).status, 409);
  await call("DELETE", `/api/admin/staff/${invited.data.id}`, { cookie: owner });
  await call("DELETE", "/api/admin/alerts", { cookie: owner });
  post.mails.length = 0;
});

test("the dashboard API is closed to everyone else", async () => {
  for (const [m, p] of [["GET", "summary"], ["GET", "orders"], ["GET", "sarees"], ["GET", "customers"], ["GET", "staff"], ["POST", "sarees"], ["DELETE", "sarees/counted"], ["PATCH", "settings"]]) {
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

test("tracking: staff paste a number, a link or the courier's whole message", async () => {
  const { readTracking, trackingLink } = await import("../src/couriers.ts");
  const read = (text, chosen) => { const r = readTracking(text, chosen); return [r.courier, r.tracking, trackingLink(r)?.url ?? null, trackingLink(r)?.exact ?? null]; };
  assert.deepEqual(read("EG123456789IN", "DTDC"), ["India Post", "EG123456789IN", "https://www.indiapost.gov.in/", false], "only India Post numbers look like this");
  assert.deepEqual(read("eg 123 456 789 in"), ["India Post", "EG123456789IN", "https://www.indiapost.gov.in/", false]);
  assert.deepEqual(read("12345678901", "blue dart"), ["Blue Dart", "12345678901", "https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo=12345678901", true]);
  assert.deepEqual(read("https://shiprocket.co/tracking/9988776655", "DTDC"), ["Shiprocket", "9988776655", "https://shiprocket.co/tracking/9988776655", true], "a known link beats the chosen courier");
  assert.deepEqual(read("Dear customer, your DTDC shipment no. D12345678 is booked. Track: http://www.dtdc.in/t?cn=D12345678. Thank you"), ["DTDC", "D12345678", "https://www.dtdc.in/t?cn=D12345678", true]);
  assert.deepEqual(read("AWB 778899001122 via Delhivery, call 9876543210")[1], "778899001122");
  assert.deepEqual(read("bus parcel, driver Raju", "Kadamba bus"), ["Kadamba bus", "BUS PARCEL, DRIVER RAJU", null, null]);
  assert.deepEqual([read("DTDC D12345678")[1], read("India Post EG123456789IN")[1], read("Delhivery-14912345678901")[1]], ["D12345678", "EG123456789IN", "14912345678901"], "the courier's name isn't part of the number");
  assert.equal(readTracking("javascript:alert(1)").url, "");
  assert.match(trackingLink({ courier: "Blue Dart", tracking: 'x"><b>', url: "" }).url, /trackNo=x%22%3E%3Cb%3E$/);
});

test("paid, sent, delivered: ready messages, undo, and the customer's tracking link", async () => {
  await call("POST", "/api/admin/sarees/counted/stock", { cookie: owner, body: { change: 1 } });
  const o = (await order([{ slug: "counted", qty: 1 }], 1000, { name: "Tara Shet", phone: "9811100011" })).data;
  const at = (method, action, body) => call(method, `/api/admin/orders/${o.number}/${action}`, { cookie: staffCookie, body });
  const start = (await call("GET", `/api/admin/orders/${o.number}`, { cookie: staffCookie })).data;
  assert.deepEqual(Object.keys(start.messages), ["ask"]);
  assert.match(start.messages.ask, /^Namaste Tara![^]*Total: ₹1,000[^]*\/order\/\?id=/);
  const paid = (await at("POST", "payments", { amount: 1000, method: "upi", paidBefore: 0 })).data;
  assert.match(paid.messages.paid, /received ₹1,000[^]*tracking link/);
  const back = (await at("DELETE", `payments/${paid.payments[0].id}`)).data;
  assert.deepEqual([back.paid, back.due, back.payments.length], [0, 1000, 0]);
  assert.ok(back.events.some((e) => e.who === "Ravi" && /Took back ₹1,000/.test(e.what)), "the history keeps it");
  assert.equal((await at("DELETE", `payments/${paid.payments[0].id}`)).status, 404, "only once");
  await at("POST", "payments", { amount: 1000, method: "upi" });
  const refund = (await at("POST", "payments", { amount: -400, method: "upi" })).data;
  assert.equal((await at("DELETE", `payments/${refund.payments[0].id}`)).status, 409, "a refunded payment can't vanish from under its refund");
  await at("DELETE", `payments/${refund.payments[1].id}`);
  const sent = (await at("POST", "status", { status: "shipped", courier: "DTDC", tracking: "https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo=55667788990" })).data;
  assert.deepEqual([sent.courier, sent.tracking], ["Blue Dart", "55667788990"]);
  assert.match(sent.messages.sent, /with Blue Dart\.\nTracking number: 55667788990\nTrack it here: https:\/\/www\.bluedart/);
  const fixed = (await at("POST", "status", { status: "shipped", courier: "DTDC", tracking: "D99887766" })).data;
  assert.deepEqual([fixed.courier, fixed.tracking, fixed.trackingLink.exact], ["DTDC", "D99887766", false], "the old link goes when the number changes");
  assert.ok(fixed.events.some((e) => /Changed the tracking with DTDC/.test(e.what)));
  const seen = (await call("GET", `/api/orders/${o.id}`)).data;
  assert.equal(seen.trackingLink.url, "https://www.dtdc.com/track-your-shipment/");
  assert.ok(!("messages" in seen) && !JSON.stringify(seen).includes("9811100011"));
  assert.match((await at("POST", "status", { status: "delivered" })).data.messages.delivered, /photo of you/);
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
/** What the photo box sends: also a tiny copy for chat to look at. */
const lookForm = (name = "Front") => { const f = photoForm(); f.set("look", png(3)); f.set("alt", name); return f; };
const photoForm = (file = png()) => { const f = new FormData(); f.set("full", file); f.set("small", png(1)); f.set("width", "1200"); f.set("height", "1600"); f.set("alt", "Front"); return f; };

test("visits: only totals, only real sarees, no robots, and only for the team to read", async () => {
  const see = (body, headers = {}) => call("POST", "/api/seen", { body, headers: { "user-agent": "Mozilla/5.0 (iPhone)", ...headers } });
  const v4 = { "cf-connecting-ip": "10.9.9.1" };
  for (const from of ["instagram", "instagram", "google"]) assert.equal((await see({ kind: "visit", from }, v4)).status, 204);
  await see({ kind: "view", slug: "counted" }, v4);
  await see({ kind: "bag", slug: "counted" }, v4);
  await see({ kind: "view", slug: "secret" }, v4);
  await see({ kind: "view", slug: "made-up" }, v4);
  await see({ kind: "visit", from: "google" }, { ...v4, "user-agent": "Googlebot/2.1" });
  assert.equal((await see({ kind: "visit", from: "<script>" }, v4)).status, 400);
  assert.equal((await see({ kind: "visit", from: "google" }, { ...v4, origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await call("GET", "/api/admin/visits")).status, 401);
  const r = (await call("GET", "/api/admin/visits?days=7", { cookie: staffCookie })).data;
  assert.deepEqual([r.visits.now, r.views.now, r.bags.now], [3, 1, 1]);
  assert.deepEqual(r.sources, [{ from: "Instagram", visits: 2 }, { from: "Google", visits: 1 }]);
  assert.deepEqual(r.sarees.map((s) => [s.slug, s.views, s.bags]), [["counted", 1, 1]]);
});

test("reels: sorted by the words in the caption, and stale invites and offers drop off", async () => {
  const { groupByWords } = await import("../src/reel-words.ts");
  const today = Date.parse("2026-12-30T12:00:00Z");
  const ago = (days) => new Date(today - days * 86_400_000).toISOString();
  const is = (caption, days = 1) => groupByWords(caption, ago(days), today);
  assert.equal(is("Day -2\nHappy customer \u2665 #handloomsarees", 140), "review");
  assert.equal(is("Client diary, green shade. Thank you dear for sharing"), "review");
  assert.equal(is("Saaj is having its last exhibition for Diwali, stall no 24"), "exhibition");
  assert.equal(is("Meet us at Rukmini Hall Ponda. Table no 8", 15), "exhibition");
  assert.equal(is("Meet us at Rukmini Hall Ponda. Table no 8", 17), null, "the stall is over");
  assert.equal(is("Dual tone lotus butta Maheshwari silk", 110), "newarrival");
  assert.equal(is("Lemon yellow tissue saree, now at 1500/-", 10), "newarrival");
  assert.equal(is("Lemon yellow tissue saree, now at 1500/-", 40), null, "an old price");
  assert.equal(is("So true #handloomsarees #exhibition"), null, "hashtags alone say nothing here");
});

test("shared links: a saree carries its photo, price and stock, and nothing twice", async () => {
  const html = await (await fetch(`${BASE}/products/counted/`)).text();
  const tag = (name) => [...html.matchAll(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`, "g"))].map((m) => m[1]);
  assert.deepEqual([tag("og:type"), tag("product:price:amount"), tag("product:price:currency"), tag("product:availability")], [["product"], ["1000"], ["INR"], ["in stock"]]);
  assert.deepEqual([tag("og:image").length, tag("og:url").length, tag("og:site_name").length], [1, 1, 1]);
});

test("colours: found from the first photo, with or without the AI, and never over what staff chose", async () => {
  const add = async (body) => (await call("POST", "/api/admin/sarees", { cookie: staffCookie, body })).data;
  const upload = async (slug, colours) => { const f = photoForm(); if (colours !== undefined) f.set("colours", colours); return (await call("POST", `/api/admin/sarees/${slug}/photos`, { cookie: staffCookie, form: f })).data.colours; };
  const names = (c) => c.map((x) => x.name);
  const seen = JSON.stringify([{ name: "Navy", hex: "#1b184a" }]);

  ai.sees = 'Sure! {"main": "Royal Blue", "border": "Gold"}';
  const a = await add({ name: "Colour test one" });
  assert.deepEqual(a.colours, []);
  const got = await upload(a.slug, seen);
  assert.deepEqual([names(got), got[0].hex], [["Navy", "Gold"], "#1b184a"], "near-twins: the measured shade decides");
  assert.match(ai.looked.at(-1), /^data:image\/png;base64,/);
  const asked = ai.looked.length;
  ai.sees = '{"main": "Red", "border": ""}';
  assert.deepEqual(names(await upload(a.slug, seen)), ["Navy", "Gold"], "a second photo changes nothing");
  assert.equal(ai.looked.length, asked, "and doesn't use up the free allowance");
  assert.deepEqual(names((await call("POST", `/api/admin/sarees/${a.slug}/colours`, { cookie: staffCookie, body: { colours: [] } })).data.colours), ["Red"], "asked again by staff");
  assert.deepEqual(names((await call("GET", `/api/admin/sarees/${a.slug}`, { cookie: staffCookie })).data.colours), ["Navy", "Gold"], "suggested, not saved");

  ai.sees = "";
  const b = await add({ name: "Colour test two" });
  assert.deepEqual(names(await upload(b.slug, seen)), ["Navy"], "the AI is down: measured colours");
  const c = await add({ name: "Colour test three" });
  assert.deepEqual(await upload(c.slug, '[{"name":"<b>x</b>","hex":"#123456"}]'), [], "nothing made up, nothing odd kept");
  ai.sees = '{"main": "Rainbow", "border": "Gold"}';
  assert.deepEqual(names(await upload(c.slug, "not json")), [], "a name that isn't on the list is ignored");

  const d = await add({ name: "Colour test four", colours: [{ name: "Bottle green" }] });
  assert.deepEqual(d.colours, [{ name: "Bottle green", hex: "#14452f" }], "a name alone is enough");
  assert.deepEqual(names(await upload(d.slug, seen)), ["Bottle green"]);
  assert.equal((await call("POST", `/api/admin/sarees/${d.slug}/colours`, { body: {} })).status, 401);
  for (const s of [a, b, c, d]) await call("DELETE", `/api/admin/sarees/${s.slug}`, { cookie: owner });
});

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
  await call("POST", "/api/admin/sarees/counted/stock", { cookie: owner, body: { change: 3 } });
  const by = async (name, phone) => (await order([{ slug: "counted", qty: 1 }], 1000, { name, phone })).data.number;
  const [veena, lata1, lata2] = [await by("Veena Gaude", "9811100021"), await by("Lata Naik", "9811100022"), await by("Lata Prabhu", "9811100023")];
  const which = await use("record_payment", { order: "Lata", method: "upi" });
  assert.ok(which.bad && which.text.includes(lata1) && which.text.includes(lata2), "two people called Lata: it asks which");
  const got = JSON.parse((await use("record_payment", { order: "veena", method: "upi" })).text);
  assert.deepEqual([got.number, got.payment, got.paid], [veena, "paid", "₹1,000"]);
  assert.match(decodeURIComponent(got.tellTheCustomer), /^https:\/\/wa\.me\/919811100021\?text=Namaste Veena!/);
  assert.ok(!/order\/\?id=/.test(decodeURIComponent(got.tellTheCustomer)), "the private order page stays out of chat");
  assert.equal((await use("record_payment", { order: "veena", method: "upi" })).bad, true, "not twice");
  assert.equal((await use("ship_order", { order: "Lata Naik", tracking: "EG123456789IN" })).bad, true, "unpaid orders aren't sent by accident");
  const gone = JSON.parse((await use("ship_order", { order: "Veena", tracking: "https://shiprocket.co/tracking/4455667788" })).text);
  assert.deepEqual([gone.status, gone.courier, gone.trackingLink], ["shipped", "Shiprocket", "https://shiprocket.co/tracking/4455667788"]);
  assert.equal(JSON.parse((await use("ship_order", { order: "9811100021", tracking: "EG123456789IN" })).text).courier, "India Post", "found by phone, tracking corrected");
  assert.equal(JSON.parse((await use("update_order_status", { order: "Veena", status: "delivered" })).text).status, "delivered");
  assert.equal((await use("message_for_customer", { order: lata1, about: "sent" })).bad, true);
  const seen = await use("get_order", { order: "SAAJ-1001" });
  assert.match(seen.text, /Temple Road/);
  assert.ok(!/"id":"[\w-]{20,}"/.test(seen.text), "the customer's private link isn't shared with Gemini");
  const ev = JSON.parse((await use("add_event", { title: "Margao stall", place: "Margao", startsOn: "2099-01-09", endsOn: "2099-01-12" })).text);
  assert.match(ev.poster, /tab=posters&kind=event&title=Margao\+stall/);
  assert.ok((await call("GET", "/api/catalogue")).data.site.notices.some((n) => n.title === "Margao stall"), "live on the site at once");
  await use("change_event", { id: ev.added.id, active: false });
  assert.ok(!(await call("GET", "/api/catalogue")).data.site.notices.length);
  await use("remove_event", { id: ev.added.id });
  await use("change_home_page", { title: "Wedding season", fromSaree: "racer", hide: ["stalls"] });
  await use("price_tags", { saree: "racer", x: 40, y: 55 });
  const arranged = (await call("GET", "/api/catalogue")).data.site.home;
  assert.deepEqual([arranged.title, arranged.photo, arranged.off, arranged.tags], ["Wedding season", "/ig/navy-zari-buti.jpg", ["stalls"], [{ slug: "racer", x: 40, y: 55 }]]);
  await use("price_tags", { saree: "racer" });
  assert.equal((await use("price_tags", { saree: "racer" })).bad, true, "no tag left to take off");
  await use("change_home_page", { title: "", show: ["stalls"] });
  await call("PATCH", "/api/admin/site", { cookie: owner, body: { home: { photo: "/site/h-veranda.webp", title: "Handloom sarees, picked by hand in Goa", tags: [["midnight-navy-zari-buti-saree", 24, 46], ["peacock-blue-motif-pallu-saree", 65, 57], ["lilac-tonal-embroidered-saree", 84, 36]].map(([slug, x, y]) => ({ slug, x, y })) } } });
  assert.equal((await use("shop_settings", { ordersOpen: false })).bad, true, "staff can't close the shop through Gemini either");
  assert.match((await use("find_customers", {})).text, /"counts"/);
  assert.equal((await use("send_email_to_customers", { audience: "everyone", subject: "Hello there", body: "A message" })).bad, true);
  await use("add_order_note", { order: "SAAJ-1001", note: "Called her" });
  assert.ok((await call("GET", "/api/admin/orders/SAAJ-1001", { cookie: owner })).data.events.some((e) => e.who === "Meena (by chat)"));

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

  // New Meta apps give another kind of key, used on another address.
  Object.assign(insta, { token: "EAAunified0123456789abcdef", down: false, shared: [], calls: [] });
  const nobody = await admin("PUT", { token: insta.token });
  assert.deepEqual([nobody.status, nobody.data.code], [400, "no_account"]);
  insta.shared = [{ id: "178414" }];
  const joined = await admin("PUT", { token: insta.token });
  assert.deepEqual([joined.status, joined.data.connected, joined.data.username, joined.data.error, joined.data.reels.length > 0], [200, true, "saaj_unified", "", true]);
  assert.ok(insta.calls.every((c) => c.startsWith("/fb/")), "never sent to the other address");

  // Staff decide where a reel goes; the next hourly check keeps it.
  const one = joined.data.reels[0].id;
  const spot = joined.data.groups.at(-1).tag;
  const place = (body, cookie = staffCookie) => call("PATCH", `/api/admin/reels/${one}`, { cookie, body });
  assert.equal((await place({ placed: "nonsense" })).status, 400);
  assert.deepEqual((await place({ placed: spot })).data.reels[0].tags, [spot]);
  assert.deepEqual((await admin("POST")).data.reels[0].tags, [spot], "kept after a check");
  assert.equal((await place({ hidden: true })).data.reels[0].hidden, true);

  // Messages: read live, answered within 24 hours, never stored.
  const them = { id: "555", username: "asha.k" }, us = { id: "178414", username: "saaj_unified" };
  const said = (id, hoursAgo, from, message, more = {}) => ({ id, message, from, created_time: new Date(Date.now() - hoursAgo * 3600_000).toISOString(), ...more });
  insta.chats = [
    { id: "chat-1", participants: { data: [us, them] }, messages: { data: [said("m2", 1, them, "Is the navy one available?"), said("m1", 2, us, "Hello!")] } },
    { id: "chat-2", participants: { data: [us, { id: "556", username: "old.friend" }] }, messages: { data: [said("m3", 30, { id: "556", username: "old.friend" }, "", { attachments: { data: [{ image_data: { url: "https://cdn.example/p.jpg" } }] } })] } },
  ];
  const chats = await call("GET", "/api/admin/chats", { cookie: staffCookie });
  assert.deepEqual([chats.data.waiting, chats.data.chats.map((c) => [c.name, c.last, c.waiting])], [1, [["asha.k", "Is the navy one available?", true], ["old.friend", "Sent a photo", false]]]);
  assert.equal((await call("GET", "/api/admin/chats")).status, 401);
  assert.deepEqual((await call("GET", "/api/admin/chats/chat-1", { cookie: staffCookie })).data.messages.map((m) => [m.text, m.mine]), [["Hello!", true], ["Is the navy one available?", false]]);
  const answered = await call("POST", "/api/admin/chats/chat-1", { cookie: staffCookie, body: { text: "Yes, 6 pieces." } });
  assert.deepEqual([answered.status, answered.data.messages.at(-1).text, insta.sent], [200, "Yes, 6 pieces.", [{ recipient: { id: "555" }, message: { text: "Yes, 6 pieces." } }]]);
  assert.equal((await call("GET", "/api/admin/chats", { cookie: staffCookie })).data.waiting, 0);
  assert.equal((await call("POST", "/api/admin/chats/chat-2", { cookie: staffCookie, body: { text: "Hi" } })).data.code, "too_late");
  assert.equal((await call("GET", "/api/admin/chats/..%2F178414", { cookie: staffCookie })).status, 400, "only a conversation's own id");
  assert.equal(insta.sent.length, 1);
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

test("the home page: price tags, sections and words the team arranges", async () => {
  const admin = (body, cookie = staffCookie) => call("PATCH", "/api/admin/site", { cookie, body: { home: body } });
  const home = async () => (await call("GET", "/api/catalogue")).data.site.home;
  const first = await home();
  assert.deepEqual([first.order[0], first.tags.length, first.low, first.high], ["hero", 3, 2000, 3000], "looks finished before anyone touches it");
  assert.equal((await admin({ title: "x" }, "")).status, 401);
  assert.equal((await admin({ buttonLink: "javascript:alert(1)" })).status, 400);
  assert.equal((await admin({ photo: "https://evil.example/x.jpg" })).status, 400);
  assert.equal((await admin({ tags: [{ slug: "racer", x: 140, y: 5 }] })).status, 400, "a tag stays on the photo");
  assert.equal((await admin({ tags: Array(13).fill({ slug: "racer", x: 1, y: 1 }) })).status, 400);
  assert.equal((await admin({ order: ["nonsense"] })).status, 400);
  assert.equal((await admin({ low: 5000, high: 3000 })).status, 400, "the boxes can't cross");
  assert.equal((await admin({ low: 5000 })).status, 400, "nor when only one of them changes");

  const up = await call("POST", "/api/admin/site-photos", { cookie: staffCookie, form: photoForm() });
  await admin({ photo: up.data.src, title: "Sankranti </script><b>sarees", tags: [{ slug: "racer", x: 12.345, y: 50 }], order: ["about", "hero"], off: ["stalls"], low: 1500, stalls: [{ town: "Ponda", place: "Rukmini Hall", days: "9 January" }] });
  const now = await home();
  assert.deepEqual(now.tags, [{ slug: "racer", x: 12.3, y: 50 }]);
  assert.deepEqual([now.order.slice(0, 2), now.order.length, now.off, now.low, now.high, now.button], [["about", "hero"], 8, ["stalls"], 1500, 3000, "Shop all sarees"], "sections left out come at the end, the rest keeps its value");
  await admin({ tags: [], title: "" });
  assert.deepEqual([(await home()).tags, (await home()).title], [[], first.title], "no tags is allowed, an empty heading isn't");

  await admin({ title: "Sankranti </script><b>sarees" });
  const page = (await call("GET", "/")).data;
  if (page.includes("data-hero=\"photo\"")) {
    assert.ok(page.includes("Sankranti &lt;/script&gt;&lt;b&gt;sarees") && page.includes(`${up.data.src}?w=`), "written into the page itself");
    assert.ok(!page.includes("</script><b>sarees"), "typed text can't become code");
  }
  const { photo, title, tags, order, off, low, stalls } = first;
  await admin({ photo, title, tags, order, off, low, stalls });
  assert.deepEqual(await home(), first);
});

test("a saree's border, pallu and own photo, and the reel that shows it", async () => {
  const made = (await call("POST", "/api/admin/sarees", { cookie: staffCookie, body: { name: "Muniya test", price: 3950, stock: 2, border: "Gold with parrots", pallu: "Woven gold", photos: [{ src: "/ig/navy-zari-buti.jpg", alt: "", width: 480, height: 600 }, { src: "/ig/rani-pink-buti.jpg", alt: "", width: 480, height: 640, own: true }] } })).data;
  const shown = (await call("GET", "/api/catalogue")).data.products.find((p) => p.slug === made.slug);
  assert.deepEqual([shown.border, shown.pallu, shown.images.map((i) => Boolean(i.own))], ["Gold with parrots", "Woven gold", [false, true]]);
  const reel = (await call("GET", "/api/admin/instagram", { cookie: staffCookie })).data.reels[0];
  if (reel) {
    assert.equal((await call("PATCH", `/api/admin/reels/${reel.id}`, { cookie: staffCookie, body: { saree: "no-such-saree" } })).status, 400);
    await call("PATCH", `/api/admin/reels/${reel.id}`, { cookie: staffCookie, body: { saree: made.slug } });
    assert.ok((await call("GET", "/api/reels")).data.reels.some((r) => r.saree === made.slug), "the website knows which saree it shows");
    await call("PATCH", `/api/admin/reels/${reel.id}`, { cookie: staffCookie, body: { saree: "" } });
  }
  await call("PATCH", `/api/admin/sarees/${made.slug}`, { cookie: staffCookie, body: { hidden: true } });
});

test("website controls: collection pictures, exhibitions and popups", async () => {
  const admin = (method, path, body, cookie = staffCookie) => call(method, `/api/admin/${path}`, { cookie, body });
  const site = async () => (await call("GET", "/api/catalogue")).data.site;
  assert.equal((await call("PATCH", "/api/admin/site", { body: { pictures: {} } })).status, 401);
  assert.equal((await admin("PATCH", "site", { pictures: { nonsense: "/ig/a.jpg" } })).status, 400);
  const up = await call("POST", "/api/admin/site-photos", { cookie: staffCookie, form: photoForm() });
  assert.equal(up.status, 201);
  assert.equal((await admin("PATCH", "site", { pictures: { "festive-edit": "https://evil.example/x.jpg" } })).status, 400);
  await admin("PATCH", "site", { pictures: { "festive-edit": up.data.src } });
  assert.equal((await site()).pictures["festive-edit"], up.data.src);
  await admin("PATCH", "site", { pictures: { "festive-edit": "" } });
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

const me = (method, path = "", body, cookie) => call(method, `/api/me${path}`, { body, cookie, headers: ip() });
let ashaCookie;

test("accounts: a mobile number alone never opens someone's orders", async () => {
  await call("PATCH", "/api/admin/sarees/counted", { cookie: owner, body: { stock: 100 } });
  const first = await order([{ slug: "counted", qty: 1 }], 1000, { phone: "9000000001", name: "Real Asha" });
  for (const [pin, want] of [["123456", /harder/], ["111111", /harder/], ["12", /6-digit/]]) assert.match((await me("POST", "/join", { phone: "9000000001", name: "Asha", pin })).data.error, want);
  // A stranger can register the number, but must not see what was ordered with it.
  const joined = await me("POST", "/join", { phone: "+91 90000 00001", name: "Asha Naik", pin: "482915", email: "asha@example.com", wantsOffers: true });
  assert.equal(joined.status, 201);
  assert.match(joined.headers.get("set-cookie"), /HttpOnly; Secure/);
  ashaCookie = cookieOf(joined);
  assert.deepEqual(joined.data.orders, [], "earlier orders stay private");
  assert.equal(joined.data.address, null);
  assert.equal((await me("POST", "/join", { phone: "9000000001", name: "Thief", pin: "739164" })).data.code, "has_account", "nobody can take over an account");
  // The order's private link is what proves it is theirs.
  assert.equal((await me("POST", "/orders", { id: "SAAJ-1001" }, ashaCookie)).status, 404);
  assert.equal((await me("POST", "/orders", { id: first.data.id }, ashaCookie)).data.orders.length, 1);
  const other = await me("POST", "/join", { phone: "9000000002", name: "Other", pin: "592604" });
  assert.equal((await me("POST", "/orders", { id: first.data.id }, cookieOf(other))).status, 409, "and can't be taken from them");
  assert.equal((await me("GET")).data.me, null);
  assert.ok(!JSON.stringify((await me("GET", "", undefined, ashaCookie)).data).match(/pin_hash|482915/));
});

test("accounts: signing in, five wrong PINs lock it, the team can make a new PIN", async () => {
  assert.equal((await me("POST", "/sign-in", { phone: "9000000001", pin: "482915" })).status, 200);
  assert.equal((await me("POST", "/sign-in", { phone: "9999999999", pin: "482915" })).data.code, "bad_pin");
  for (let i = 0; i < 5; i++) assert.equal((await me("POST", "/sign-in", { phone: "9000000001", pin: `10203${i}` })).status, 401);
  assert.equal((await me("POST", "/sign-in", { phone: "9000000001", pin: "482915" })).data.code, "locked", "even the right PIN waits now");
  const { customers } = (await call("GET", "/api/admin/customers?search=90000 00001", { cookie: staffCookie })).data;
  const { pin } = (await call("POST", `/api/admin/customers/${customers[0].id}/pin`, { cookie: staffCookie, body: {} })).data;
  assert.equal((await me("GET", "", undefined, ashaCookie)).data.me, null, "a new PIN signs every device out");
  const back = await me("POST", "/sign-in", { phone: "9000000001", pin });
  assert.equal(back.status, 200);
  ashaCookie = cookieOf(back);
});

test("Google sign-in: only Google's own signed answer for this shop is accepted", async () => {
  const go = (credential) => me("POST", "/google", { credential });
  assert.equal((await go(googleToken({}))).status, 400, "off until the owner adds the client id");
  assert.equal((await call("PUT", "/api/admin/google", { cookie: staffCookie, body: { clientId: "" } })).status, 403);
  await call("PUT", "/api/admin/google", { cookie: owner, body: { clientId: "shop-1.apps.googleusercontent.com" } });
  const forged = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  for (const bad of [googleToken({ aud: "someone-else" }), googleToken({ iss: "https://evil.example" }), googleToken({ exp: 1 }), googleToken({}, forged), "a.b.c", googleToken({}).slice(0, -6)]) assert.equal((await go(bad)).status, 401);
  const ok = await go(googleToken({}));
  assert.deepEqual([ok.status, ok.data.name, ok.data.email, ok.data.phone], [200, "Meera Desai", "meera@example.com", ""]);
  assert.equal((await me("PATCH", "", { phone: "9000000001" }, cookieOf(ok))).status, 409, "can't attach someone else's number");
  assert.equal((await go(googleToken({}))).data.name, "Meera Desai", "the same person comes back to the same account");
});

test("customers: new, bought once, twice, regular, and gifts stay in the buyer's account", async () => {
  const group = async () => (await me("GET", "", undefined, ashaCookie)).data.me.group;
  assert.equal(await group(), "first");
  const buy = (more) => call("POST", "/api/orders", { body: buyer([{ slug: "counted", qty: 1 }], 1000, { phone: "9000000001", ...more }), cookie: ashaCookie, headers: ip() });
  await buy();
  assert.equal(await group(), "second");
  await buy({ phone: "9000000077", name: "Her sister" });
  const mine = (await me("GET", "", undefined, ashaCookie)).data.me;
  assert.deepEqual([mine.group, mine.orders.length], ["regular", 3]);
  assert.equal(mine.address.city, "Ponda");
  const seen = (await call("GET", "/api/admin/customers?group=regular", { cookie: staffCookie })).data;
  assert.ok(seen.customers.some((c) => c.phone === "9000000001" && c.orders === 3 && c.wantsOffers));
  assert.equal((await call("GET", "/api/admin/customers")).status, 401);
});

test("offers: right people, right amount, counted by the shop and not the browser", async () => {
  const save = (o) => call("POST", "/api/admin/offers", { cookie: staffCookie, body: { minTotal: 0, audience: "everyone", percent: null, amount: null, ...o } });
  assert.equal((await save({ code: "BOTH", title: "Both", percent: 10, amount: 100 })).status, 400);
  assert.equal((await save({ code: "HUGE", title: "Huge", percent: 95 })).status, 400);
  await save({ code: "first10", title: "10% off your first saree", percent: 10, audience: "first" });
  await save({ code: "LOYAL", title: "₹300 for regulars", amount: 300, audience: "regular", minTotal: 1500 });
  await save({ code: "OLD", title: "Finished", amount: 50, endsOn: "2020-01-01" });
  const check = (code, itemsTotal, phone) => call("POST", "/api/offer-check", { body: { code, itemsTotal, phone }, headers: ip() });
  assert.equal((await check("FIRST10", 1000, "9000000055")).data.discount, 100);
  assert.match((await check("FIRST10", 1000, "9000000001")).data.error, /first order/);
  assert.match((await check("LOYAL", 1000, "9000000001")).data.error, /1,500/);
  assert.equal((await check("OLD", 1000, "9000000055")).status, 400);
  assert.equal((await check("NOPE", 1000, "9000000055")).status, 400);
  const lie = await order([{ slug: "counted", qty: 1 }], 100, { phone: "9000000055", offer: "FIRST10" });
  assert.equal(lie.data.code, "price_changed", "the browser can't choose its own discount");
  const ok = await order([{ slug: "counted", qty: 1 }], 900, { phone: "9000000055", offer: "first10" });
  const saved = (await call("GET", `/api/admin/orders/${ok.data.id}`, { cookie: owner })).data;
  assert.deepEqual([saved.discount, saved.total, saved.offerCode], [100, 900, "FIRST10"]);
  assert.equal((await order([{ slug: "counted", qty: 1 }], 900, { phone: "9000000055", offer: "FIRST10" })).status, 400, "a first-order code works once");
  assert.deepEqual((await me("GET", "", undefined, ashaCookie)).data.me.offers.map((o) => o.code), ["LOYAL"], "she sees only her own offers");
});

test("messages: only people who said yes, only with SAAJ's own domain, and one click stops them", async () => {
  const send = (more = {}) => call("POST", "/api/admin/messages", { cookie: staffCookie, body: { audience: "everyone", subject: "New Paithani sarees, {name}", body: "They came this morning.\n\nCome and see.", link: "/shop", linkLabel: "See them", ...more } });
  assert.equal((await send()).data.code, "no_mail");
  post.mails.length = 0;
  await call("PUT", "/api/admin/alerts", { cookie: owner, body: { key: "re_test_0123456789", to: ["saaj@example.com"] } });
  assert.equal((await send()).data.code, "no_domain");
  await call("PUT", "/api/admin/alerts", { cookie: owner, body: { key: "re_test_0123456789", to: ["saaj@example.com"], from: "SAAJ <hello@saaj.example>" } });
  post.mails.length = 0;
  assert.equal((await send({ link: "javascript:alert(1)" })).status, 400);
  const out = await send();
  assert.deepEqual([out.status, out.data.messages[0].sent], [201, 1]);
  const [mail] = Object.values(post.mails[0]).filter((v) => v?.to);
  assert.deepEqual([mail.to, mail.subject, mail.from], [["asha@example.com"], "New Paithani sarees, Asha", "SAAJ <hello@saaj.example>"]);
  assert.match(mail.reply_to, /@/, "answers reach the team");
  assert.ok(!JSON.stringify(post.mails).includes("meera@example.com"), "Meera never said yes");
  // Forgotten PIN: the same answer for everyone, one email, a link that works once.
  post.mails.length = 0;
  assert.deepEqual((await me("POST", "/forgot", { phone: "9000000001" })).data, (await me("POST", "/forgot", { phone: "9111111111" })).data);
  const pinMail = await until(() => post.mails[0]);
  assert.deepEqual([post.mails.length, pinMail.to], [1, ["asha@example.com"]]);
  const pinToken = new URL(/https?:\S+reset=\S+/.exec(pinMail.text)[0]).searchParams.get("reset");
  assert.match((await me("POST", "/reset", { token: pinToken, pin: "123456" })).data.error, /harder/);
  const renewed = await me("POST", "/reset", { token: pinToken, pin: "705318" });
  assert.equal(renewed.status, 200);
  assert.equal((await me("POST", "/reset", { token: pinToken, pin: "918273" })).data.code, "expired");
  assert.equal((await me("GET", "", undefined, ashaCookie)).data.me, null);
  ashaCookie = cookieOf(renewed);
  const stop = /https?:[^\s"]*unsubscribe[^\s"]*/.exec(mail.text)[0];
  const q = new URL(stop).search;
  assert.equal((await call("POST", `/api/stop-offers${q.slice(0, -3)}zzz`)).status, 400);
  assert.equal((await call("POST", `/api/stop-offers${q}`)).status, 200);
  assert.equal((await me("GET", "", undefined, ashaCookie)).data.me.wantsOffers, false);
  assert.equal((await send()).data.code, "nobody");
  await call("DELETE", "/api/admin/alerts", { cookie: owner });
});

test("see it on you: needs a sign-in and a yes, stays in the free limit, keeps no photo", async () => {
  const form = (more = {}) => { const f = new FormData(); f.set("person", png()); f.set("saree", png(2)); f.set("agreed", "yes"); for (const [k, v] of Object.entries(more)) v === null ? f.delete(k) : f.set(k, v); return f; };
  const go = (f, cookie = ashaCookie) => call("POST", "/api/try-on", { form: f, cookie });
  assert.equal((await go(form(), "")).status, 401);
  assert.equal((await go(form({ agreed: "no" }))).status, 400);
  assert.equal((await go(form({ person: null }))).status, 400);
  assert.equal((await go(form({ person: new File(["<svg/>"], "x.png") }))).status, 400);
  const ok = await go(form());
  assert.deepEqual([ok.status, ok.headers.get("content-type"), ok.headers.get("cache-control")], [200, "image/png", "no-store"]);
  assert.ok(ai.asked[0].includes("input_image_0") && ai.asked[0].includes("fully and modestly dressed"));
  ai.status = 500;
  assert.equal((await go(form())).status, 502);
  ai.status = 200;
  assert.equal((await call("GET", "/api/try-on", { cookie: ashaCookie })).data.left, 2, "a failed try isn't counted");
  await Promise.all([go(form()), go(form()), go(form()), go(form())]);
  assert.equal(ai.asked.length, 4, "never more than three a day, even all at once");
  assert.equal((await go(form())).status, 429);
  assert.equal((await call("POST", "/api/admin/try-on", { form: form(), cookie: staffCookie })).status, 200, "the team has its own limit");
});

test("a finished poster on the site is marked, so its words aren't repeated", async () => {
  const [made] = (await call("POST", "/api/admin/notices", { cookie: owner, body: { title: "Poster test", inHome: true, active: true, isPoster: true } })).data.filter((n) => n.title === "Poster test");
  const live = async () => (await call("GET", "/api/catalogue")).data.site.notices.find((n) => n.id === made.id);
  assert.equal((await live()).isPoster, true);
  await call("PATCH", `/api/admin/notices/${made.id}`, { cookie: owner, body: { isPoster: false } });
  assert.equal((await live()).isPoster, false);
  await call("DELETE", `/api/admin/notices/${made.id}`, { cookie: owner });
});

/** Signs a new member of staff in through the chat app's page, and returns their tools. */
async function chat(name, role = "staff") {
  const person = role === "owner" ? { passcode: ownerCode } : (await call("POST", "/api/admin/staff", { cookie: owner, body: { name } })).data;
  const redirect = "https://claude.ai/api/mcp/auth_callback";
  const { client_id } = (await call("POST", "/oauth/register", { body: { client_name: "Claude", redirect_uris: [redirect], token_endpoint_auth_method: "none" } })).data;
  const verifier = randomBytes(32).toString("base64url");
  const ask = `/authorize?${new URLSearchParams({ response_type: "code", client_id, redirect_uri: redirect, state: "s", scope: "shop", resource: `${BASE}/mcp`, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" })}`;
  const page = await call("GET", ask);
  const done = await call("POST", ask, { cookie: page.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), form: new URLSearchParams({ handle: /name="handle" value="([^"]+)"/.exec(page.data)[1], passcode: person.passcode, decision: "approve" }), headers: ip() });
  const code = new URL(done.headers.get("location")).searchParams.get("code");
  const { access_token } = (await call("POST", "/oauth/token", { form: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirect, client_id, code_verifier: verifier, resource: `${BASE}/mcp` }) })).data;
  let id = 0;
  const mcp = async (method, params = {}) => (await call("POST", "/mcp", { body: { jsonrpc: "2.0", id: ++id, method, params }, headers: { authorization: `Bearer ${access_token}`, accept: "application/json, text/event-stream" } })).data.result;
  await mcp("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  const use = async (tool, args = {}) => {
    const r = await mcp("tools/call", { name: tool, arguments: args });
    const text = r.content[0].text;
    let data = text;
    try { data = JSON.parse(text); } catch {}
    return { bad: r.isError === true, text, data, content: r.content, box: r.structuredContent };
  };
  return { mcp, use };
}
const dayFrom = (n) => new Date(Date.now() + 330 * 60000 + n * 86400000).toISOString().slice(0, 10);

test("photos by chat: the box, a look at them, and into stock", async () => {
  const { mcp, use } = await chat("Ritu");
  const { tools } = await mcp("tools/list");
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length);
  assert.ok(tools.every((t) => t.description.length > 30 && typeof t.annotations.readOnlyHint === "boolean"));
  const uri = tools.find((t) => t.name === "photo_box")._meta.ui.resourceUri;
  const [box] = (await mcp("resources/read", { uri })).contents;
  assert.equal(box.mimeType, "text/html;profile=mcp-app");
  assert.deepEqual(box._meta.ui.csp, { connectDomains: [BASE] }, "the box may talk to our shop and nothing else");
  assert.ok(!/<script[^>]+src=|https?:\/\/(?!localhost)/.test(box.text), "and loads nothing from elsewhere");

  assert.match((await use("uploaded_photos")).text, /No photos/);
  const opened = await use("photo_box");
  assert.equal(opened.data.link, opened.box.page);
  const send = new URL(opened.box.send);
  const tray = (more) => call("POST", send.pathname + send.search, { form: lookForm(), headers: { origin: "https://abc.claudemcpcontent.com" }, ...more });
  const first = await tray();
  assert.deepEqual([first.status, first.headers.get("access-control-allow-origin"), first.data.photos.length], [200, "*", 1], "works from inside the chat app");
  assert.equal((await tray({ form: photoForm(new File(["<svg/>"], "x.png")) })).status, 400);
  assert.equal((await call("POST", "/api/tray?t=wrong", { form: lookForm() })).status, 403);
  assert.equal((await call("POST", "/api/admin/site-photos", { cookie: staffCookie, form: photoForm(), headers: { origin: "https://abc.claudemcpcontent.com" } })).status, 403, "everything else still refuses other websites");
  for (let i = 0; i < 6; i++) await tray();

  const seen = await use("uploaded_photos");
  assert.deepEqual([seen.data.photos.length, seen.content.filter((c) => c.type === "image").length, seen.data.photos[0].shape], [7, 5, "tall"]);
  assert.equal((await use("uploaded_photos", { from: 6 })).content.filter((c) => c.type === "image").length, 2);
  assert.match((await (await chat("Someone else")).use("uploaded_photos")).text, /No photos/, "each person sees their own");
  const ids = seen.data.photos.map((p) => p.id);

  ai.sees = '{"main": "Red", "border": "Gold"}';
  assert.equal((await use("add_sarees_from_photos", { sarees: [{ name: "Chat one", price: 2400, stock: 2, photos: ["nope"] }] })).bad, true);
  const many = await use("add_sarees_from_photos", { sarees: [{ name: "Chat red", price: 2400, stock: 2, photos: [ids[0], ids[1]] }, { name: "Chat red", price: null, stock: null, photos: [ids[2]], colours: [{ name: "Green" }] }] });
  assert.deepEqual(many.data.added.map((s) => [s.slug, s.price, s.stock, s.onSite, s.photos, s.colours]), [["chat-red", 2400, 2, true, 2, ["Red", "Gold"]], ["chat-red-2", null, "not counted", true, 1, ["Green"]]]);
  const live = (await call("GET", "/api/catalogue")).data.products.find((p) => p.slug === "chat-red");
  assert.deepEqual([live.left, live.images[0].src, live.images[0].width], [2, `/photos/${ids[0]}`, 1200], "in the shop at once");
  assert.equal((await fetch(BASE + live.images[0].src)).status, 200);
  assert.equal((await use("uploaded_photos")).data.photos.length, 4, "used ones are out of the way");
  const single = await use("add_saree", { name: "Chat quiet", price: 1200, stock: 1, photos: [ids[3]], showOnSite: false });
  assert.deepEqual([single.data.added.onSite, single.data.uploadLink], [false, undefined]);
  await use("add_photos_to_saree", { saree: "chat-red", photos: [ids[4]], asMain: true });
  assert.equal((await call("GET", "/api/admin/sarees/chat-red", { cookie: owner })).data.photos[0].src, `/photos/${ids[4]}`);

  const web = await use("picture_from_link", { link: `http://localhost:${PORT + 3}/picture.png`, name: "From Canva" });
  assert.equal(web.bad, false, web.text);
  const fetched = (await use("uploaded_photos")).data.photos.find((p) => p.id === web.data.id);
  assert.deepEqual([fetched.name, fetched.shape], ["From Canva", "wide"]);
  assert.match((await fetch(`${BASE}/photos/${web.data.id}`)).headers.get("content-type"), /image\/webp/);
  assert.match((await use("picture_from_link", { link: `http://localhost:${PORT + 3}/page` })).text, /opens a page/);
  assert.match((await use("picture_from_link", { link: "ftp://x.example/a.png" })).text, /couldn't be opened|https/);

  await use("change_home_page", { uploadedPhoto: web.data.id, pictureFor: "about" });
  assert.equal((await call("GET", "/api/catalogue")).data.site.home.aboutPhoto, `/photos/${web.data.id}`);
  await call("PATCH", "/api/admin/site", { cookie: owner, body: { home: { aboutPhoto: "/site/s-folded.webp" } } });
  for (const s of ["chat-red", "chat-red-2", "chat-quiet"]) await call("DELETE", `/api/admin/sarees/${s}`, { cookie: owner });
  ai.sees = "";
});

test("posters by chat: drawn, shown, and full width on top of the home page", async () => {
  const { use } = await chat("Poster maker");
  const made = await use("make_poster", { kind: "event", title: "Ponda stall", highlight: "Stall 22", startsOn: "2099-01-09", endsOn: "2099-01-12", fromSaree: "racer" });
  assert.deepEqual([made.bad, made.content[1].type], [false, "image"]);
  assert.match(made.data.changeByHand, /highlight=Stall\+22/);
  const plan = drawer.plans.at(-1);
  assert.deepEqual([plan.look, plan.photo, plan.shape, plan.code], ["photo", "/ig/navy-zari-buti.jpg", "post", "site"]);
  drawer.status = 429;
  const later = await use("make_poster", { kind: "offer", title: "On every saree", highlight: "10% off" });
  assert.deepEqual([later.bad, later.content.length], [false, 1], "no drawing time left today: it still hands over the finished link");
  assert.match(later.data.open, /tab=posters&kind=offer/);
  drawer.status = 200;

  const site = async () => (await call("GET", "/api/catalogue")).data.site.posters;
  assert.deepEqual(await site(), []);
  assert.equal((await use("put_poster_on_top", { title: "No picture" })).bad, true);
  const one = await use("put_poster_on_top", { title: "Sankranti </script><b>sarees", line: "New this week", fromSaree: "racer", button: "See them", buttonLink: "/shop", endsOn: dayFrom(5) });
  assert.equal(one.bad, false, one.text);
  assert.deepEqual([one.data.poster.state, one.data.poster.kind], ["showing", "words"]);
  const two = await use("put_poster_on_top", { title: "Ponda stall", uploadedPhoto: made.data.id });
  assert.equal(two.data.poster.kind, "picture", "a finished poster is shown whole");
  assert.deepEqual((await site()).map((p) => p.title), ["Ponda stall", "Sankranti </script><b>sarees"], "the newest comes first");
  assert.ok(!("active" in (await site())[0]));
  await use("put_poster_on_top", { id: two.data.poster.id, showFrom: dayFrom(2) });
  assert.equal((await site()).length, 1, "waits for its day");
  await use("put_poster_on_top", { id: two.data.poster.id, showFrom: "", position: 2 });
  assert.deepEqual((await site()).map((p) => p.title), ["Sankranti </script><b>sarees", "Ponda stall"]);
  const page = (await call("GET", "/")).data;
  if (page.includes("data-top-posters")) {
    assert.ok(page.includes("<h1>Sankranti &#60;/script&#62;&#60;b&#62;sarees</h1>"), "written into the page itself");
    assert.ok(!page.includes("</script><b>sarees"), "typed text can't become code");
  }
  assert.equal((await use("put_poster_on_top", { id: one.data.poster.id, buttonLink: "javascript:alert(1)" })).bad, true);
  assert.equal((await use("put_poster_on_top", { id: one.data.poster.id, startsOn: dayFrom(9) })).bad, true);
  await call("PATCH", `/api/admin/posters/${one.data.poster.id}`, { cookie: staffCookie, body: { active: false } });
  assert.equal((await use("top_posters")).data.find((p) => p.id === one.data.poster.id).state, "off");
  assert.equal((await call("POST", "/api/admin/posters", { body: { title: "x" } })).status, 401);

  const ev = (await use("add_event", { title: "Mapusa stall", uploadedPhoto: made.data.id })).data;
  assert.deepEqual([ev.added.isPoster, ev.added.photo], [true, `/photos/${made.data.id}`]);
  await use("change_event", { id: ev.added.id, fromSaree: "racer" });
  assert.deepEqual((await call("GET", "/api/catalogue")).data.site.notices.map((n) => [n.isPoster, n.photo]), [[false, "/ig/navy-zari-buti.jpg"]], "its picture can be changed too");
  await use("remove_event", { id: ev.added.id });
  await use("remove_top_poster", { id: one.data.poster.id });
  await use("remove_top_poster", { id: two.data.poster.id });
  assert.equal((await use("remove_top_poster", { id: "gone" })).bad, true);
  assert.deepEqual(await site(), []);
});

test("vouchers: once each, for the right person, counted from real orders", async () => {
  const { use } = await chat("Voucher maker");
  await call("POST", "/api/admin/sarees/counted/stock", { cookie: owner, body: { change: 20 } });
  const check = (code, itemsTotal, phone = "") => call("POST", "/api/offer-check", { body: { code, itemsTotal, phone }, headers: ip() });
  const buy = (code, total, phone, more) => order([{ slug: "counted", qty: 1 }], total, { phone, offer: code, name: "Voucher buyer", ...more });

  assert.equal((await use("make_vouchers", { name: "Both", amount: 100, percent: 10, count: 2 })).bad, true);
  const set = (await use("make_vouchers", { name: "Ponda stall", amount: 200, minTotal: 900, count: 3, endsOn: dayFrom(10) })).data;
  assert.deepEqual([set.set, set.made, set.title], ["Ponda stall", 3, "₹200 off on ₹900 or more"]);
  assert.ok(set.vouchers.every((v) => /^PONDA[2-9A-Z]{6}$/.test(v.code) && v.link === `${BASE}/?code=${v.code}`), JSON.stringify(set.vouchers));
  const [a, b, c] = set.vouchers.map((v) => v.code);
  const visitors = (await call("GET", "/api/catalogue")).data.offers.map((o) => o.code);
  assert.ok(!visitors.some((x) => x.startsWith("PONDA")), "vouchers are never shown to other visitors");

  const look = await call("POST", "/api/offer-look", { body: { code: a.toLowerCase() }, headers: ip() });
  assert.deepEqual([look.status, look.data.title], [200, set.title]);
  assert.equal((await call("POST", "/api/offer-look", { body: { code: "MADEUP1" }, headers: ip() })).status, 400);
  assert.equal((await check(a, 1000)).data.needsPhone, true);
  assert.equal((await check(a, 1000, "9700000001")).data.discount, 200);
  assert.match((await check(a, 800, "9700000001")).data.error, /₹900 or more/);
  const both = await Promise.all([buy(a, 800, "9700000001"), buy(a, 800, "9700000002"), buy(a, 800, "9700000003")]);
  assert.equal(both.filter((r) => r.status === 201).length, 1, "three people at once: one gets it");
  assert.match((await check(a, 1000, "9700000004")).data.error, /already been used/);
  const placed = both.find((r) => r.status === 201).data;
  await call("POST", `/api/admin/orders/${placed.id}/payments`, { cookie: owner, body: { amount: 800, method: "upi" } });
  const undone = (await buy(b, 800, "9700000005")).data;
  await call("POST", `/api/admin/orders/${undone.id}/status`, { cookie: owner, body: { status: "cancelled" } });
  assert.equal((await check(b, 1000, "9700000006")).status, 200, "a cancelled order gives the voucher back");

  const result = (await use("voucher_results", { of: "ponda stall" })).data;
  assert.deepEqual([result.totals.used, result.totals.sales, result.totals.given, result.totals.received, result.totals.newCustomers], [1, 800, 200, 800, 1]);
  assert.deepEqual([result.codes.length, result.orders.length, result.orders[0].number], [3, 1, placed.number]);
  const mine = result.codes.find((x) => x.code === a);
  assert.deepEqual([mine.state, mine.opened, mine.tried, mine.refused], ["used up", 1, 1, 2]);
  const all = (await use("voucher_results")).data;
  assert.deepEqual(all.voucherSets.map((s) => [s.set, s.vouchers, s.used, s.left]), [["Ponda stall", 3, 1, 2]]);
  assert.ok(all.offers.some((o) => o.code === "FIRST10" && o.used === 1 && o.sales === 900));

  await use("change_voucher_set", { set: "Ponda stall", active: false });
  assert.match((await check(c, 1000, "9700000007")).data.error, /isn't valid/);
  assert.deepEqual((await use("change_voucher_set", { set: "Ponda stall", deleteUnused: true })).data.map((s) => s.vouchers), [2], "the unused one goes; the two with orders stay for the results");

  // Made for one person.
  const own = (await use("make_vouchers", { name: "Asha birthday", percent: 50, maxDiscount: 300, phones: ["+91 90000 00001"] })).data.vouchers[0];
  assert.match(decodeURIComponent(own.sendOnWhatsApp), new RegExp(`^https://wa\\.me/919000000001\\?text=Namaste Asha! A gift from SAAJ: 50% off\\. Your code is ${own.code}`));
  assert.match((await check(own.code, 1000, "9700000008")).data.error, /another mobile number/);
  assert.equal((await check(own.code, 1000, "9000000001")).data.discount, 300, "a percentage stops at the most it may take off");
  assert.ok((await me("GET", "", undefined, ashaCookie)).data.me.offers.some((o) => o.code === own.code), "and it is in her account");

  // An ordinary offer with limits.
  await use("save_offer", { code: "FEW", title: "₹50 for the first two", amount: 50, maxUses: 2, perPerson: 1, startsOn: dayFrom(1) });
  assert.match((await check("FEW", 1000, "9700000010")).data.error, /works from/);
  const few = (await use("save_offer", { code: "few", startsOn: "", amount: 60 })).data;
  assert.deepEqual([few.amount, few.maxUses, few.title, few.onSite], [60, 2, "₹50 for the first two", false], "only what was sent changes");
  assert.equal((await use("save_offer", { code: "FEW", percent: 5 })).data.amount, null, "one kind replaces the other");
  await use("save_offer", { code: "FEW", amount: 60 });
  assert.equal((await buy("FEW", 940, "9700000010")).status, 201);
  assert.match((await check("FEW", 1000, "9700000010")).data.error, /already used/);
  assert.equal((await buy("FEW", 940, "9700000011")).status, 201);
  assert.match((await check("FEW", 1000, "9700000012")).data.error, /used up/);
  const report = (await call("GET", "/api/admin/offers?of=FEW", { cookie: staffCookie })).data;
  assert.deepEqual([report.totals.used, report.totals.given, report.daily.length, report.daily.at(-1).used], [2, 120, 30, 2]);
  assert.equal((await call("GET", "/api/admin/offers")).status, 401);
  for (const code of ["FEW", own.code]) await call("DELETE", `/api/admin/offers/${code}`, { cookie: owner });
});

test("closing the shop: visitors get a friendly page, the team and orders carry on", async () => {
  const set = (body, cookie = owner) => call("PUT", "/api/admin/closed", { cookie, body });
  assert.equal((await set({ closed: true }, staffCookie)).status, 403);
  assert.equal((await (await chat("Curious")).use("close_shop", { closed: true })).bad, true, "nor through chat");
  assert.equal((await set({ closed: true, opensAt: "2020-01-01T10:00" })).status, 400);
  const mine = (await order([{ slug: "counted", qty: 1 }], 1000, { phone: "9700000020" })).data;

  const { use } = await chat("Neha", "owner");
  const shut = (await use("close_shop", { closed: true, message: "Back after <b>Sankranti</b>", opensAt: "2099-01-15T18:30" })).data;
  assert.deepEqual([shut.closed, shut.opensAt], [true, "2099-01-15T13:00:00.000Z"]);
  assert.equal((await use("shop_summary")).data.shopClosed.message, "Back after <b>Sankranti</b>");
  for (const path of ["/", "/shop/", "/products/counted/"]) {
    const r = await call("GET", path);
    assert.deepEqual([r.status, r.headers.get("cache-control"), Number(r.headers.get("retry-after")) > 0], [503, "no-store", true], path);
    assert.ok(r.data.includes("Back after &lt;b&gt;Sankranti") || r.data.includes("Back after &#60;b&#62;Sankranti"), "the message, never as code");
  }
  assert.equal((await order([{ slug: "counted", qty: 1 }], 1000)).data.code, "closed");
  assert.equal((await call("GET", "/api/catalogue")).data.ordersOpen, false);
  assert.equal((await call("GET", `/api/orders/${mine.id}`)).status, 200, "customers can still see their order");
  for (const path of ["/dashboard/", "/order/", "/sitemap.xml", "/authorize"]) assert.notEqual((await call("GET", path)).status, 503, path);
  assert.notEqual((await call("GET", "/", { cookie: staffCookie })).status, 503, "the team still sees the shop");
  assert.equal((await call("GET", "/api/catalogue", { cookie: staffCookie })).data.ordersOpen, true);
  assert.equal((await call("GET", "/api/admin/summary", { cookie: staffCookie })).data.closed.message, "Back after <b>Sankranti</b>");

  await set({ closed: true, opensAt: new Date(Date.now() + 1500).toISOString() });
  assert.equal((await call("GET", "/shop/")).status, 503);
  await new Promise((r) => setTimeout(r, 1700));
  assert.notEqual((await call("GET", "/shop/")).status, 503, "opens by itself");
  await set({ closed: true, opensAt: "" });
  assert.equal((await set({ closed: false })).data.closed, null);
  assert.notEqual((await call("GET", "/shop/")).status, 503);
});

test("two prices: the usual price shows only when it is higher", async () => {
  const set = (body) => call("PATCH", "/api/admin/sarees/counted", { cookie: owner, body });
  const shown = async () => (await call("GET", "/api/catalogue")).data.products.find((p) => p.slug === "counted").mrp;
  await set({ mrp: 1500 });
  assert.equal(await shown(), 1500);
  await set({ mrp: 900 });
  assert.equal(await shown(), undefined);
  await set({ mrp: null });
});

test("unknown pages and hidden sarees give 404, old admin goes to the dashboard", async () => {
  assert.equal((await call("GET", "/api/nope")).status, 404);
  assert.equal((await call("GET", "/products/secret/")).status, 404);
  assert.equal((await call("GET", "/photos/../../etc")).status, 404);
  assert.match((await call("GET", "/admin/")).headers.get("location"), /\/dashboard\/$/);
  assert.match((await call("GET", "/sitemap.xml")).data, /products\/counted\//);
});
