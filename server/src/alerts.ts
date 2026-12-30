/**
 * The "new order" email to SAAJ's team, sent through Resend.
 *
 * The customer never waits for it: it goes out after the order is saved. If Resend can't be
 * reached, the hourly job tries again for a day. The order itself is always in the dashboard.
 */
import { z } from "zod";
import { getOrder, parse, type Order } from "./shop";
import { ShopError, escapeHtml, now, rupees } from "./util";

/** Works without a domain, but Resend then only delivers to the address the Resend account was opened with. */
const TEST_SENDER = "SAAJ orders <onboarding@resend.dev>";

const get = async (env: Env, key: string) => (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string }>())?.value ?? "";
const put = (env: Env, key: string, value: string) => env.DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2").bind(key, value);

type Result = { ok: true } | { ok: false; again: boolean; reason: string };

type Mail = { from: string; to: string[]; subject: string; html: string; text: string; reply_to?: string; headers?: Record<string, string> };
const send = (env: Env, key: string, mail: Mail, idempotencyKey: string) => resend(env, key, "/emails", mail, idempotencyKey);

export async function resend(env: Env, key: string, path: "/emails" | "/emails/batch", mail: Mail | Mail[], idempotencyKey: string): Promise<Result> {
  // Nobody reads the sender's own address, so an answer to any email goes to the team's inbox.
  const [team] = JSON.parse((await get(env, "alert_to")) || "[]") as string[];
  const answered = (m: Mail) => ({ ...(team && { reply_to: team }), ...m });
  let res: Response;
  try {
    res = await fetch(`${env.RESEND_API}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(Array.isArray(mail) ? mail.map(answered) : answered(mail)),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, again: true, reason: "Resend couldn't be reached. It will be tried again within the hour." };
  }
  if (res.ok) return { ok: true };
  const said = ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "";
  console.error(JSON.stringify({ at: `resend ${path}`, status: res.status, said }));
  // 409: Resend already accepted this order's email earlier.
  if (res.status === 409) return { ok: true };
  if (res.status === 401) return { ok: false, again: false, reason: "Resend didn't accept the key. Make a new one and paste it again." };
  if (res.status === 403) return { ok: false, again: false, reason: "Without your own domain, Resend only sends to the email address its account was opened with. Use that address, or add a domain in Resend." };
  if (res.status === 429) return { ok: false, again: true, reason: "Resend's limit for now is used up. It will be tried again within the hour." };
  if (res.status >= 500) return { ok: false, again: true, reason: "Resend had a problem. It will be tried again within the hour." };
  return { ok: false, again: false, reason: `Resend refused the email${said ? `: ${said}` : "."}` };
}

export function orderMail(env: Env, order: Order) {
  const { customer: c } = order;
  const first = c.name.split(" ")[0];
  const total = order.total == null ? "price to be set" : rupees(order.total);
  const address = [c.address, [c.city, c.state].filter(Boolean).join(", ") + (c.pincode ? ` ${c.pincode}` : "")].filter((x) => x.trim());
  const open = `${env.PUBLIC_URL}/dashboard/?order=${order.number}`;
  const hello = `Hello ${first}! This is SAAJ, about your order ${order.number}.`;
  const chat = `https://wa.me/91${c.phone}?text=${encodeURIComponent(hello)}`;
  const line = (i: Order["items"][number]) => `${i.name}${i.colour ? ` (${i.colour})` : ""} × ${i.qty}`;
  const price = (i: Order["items"][number]) => (i.price == null ? "No price yet" : rupees(i.price * i.qty));
  // Our own pictures have a small copy; uploaded ones answer to ?w=.
  const photo = (src: string) => `${env.PUBLIC_URL}${src.startsWith("/site/") ? src.replace(/\.webp$/, "-480.webp") : `${src}?w=480`}`;

  const text = [
    `New order ${order.number}`, "", ...order.items.map((i) => `${line(i)}: ${price(i)}`), `Total: ${total}`, "", c.name, `Phone ${c.phone}`, ...(c.email ? [c.email] : []), ...address,
    ...(order.customerNote ? ["", `Note: ${order.customerNote}`] : []), "", "The stock is already held for this order.", "", `Open the order: ${open}`, `WhatsApp ${first}: ${chat}`,
  ].join("\n");

  const e = escapeHtml;
  const cell = "padding:14px 0;border-bottom:1px solid #e3dbdf;vertical-align:top";
  const button = (href: string, label: string, colour: string) =>
    `<a href="${e(href)}" style="display:inline-block;margin:0 8px 10px 0;padding:14px 24px;border-radius:99px;background:${colour};color:#ffffff;font-weight:600;text-decoration:none">${e(label)}</a>`;
  const html = `<!doctype html><html><body style="margin:0;background:#fbf6f7;font:16px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1a2238">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px"><tr><td style="padding:28px">
<p style="margin:0;color:#4a5068">New order from the website</p>
<h1 style="margin:4px 0 20px;font:400 30px/1.15 Georgia,serif;color:#1d2a4f">${e(order.number)}, ${e(total)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${order.items
    .map(
      (i) => `<tr><td width="76" style="${cell}">${i.photo ? `<img src="${e(photo(i.photo))}" width="64" height="86" alt="" style="display:block;border-radius:8px;object-fit:cover">` : ""}</td>
<td style="${cell}"><strong style="font-weight:600">${e(i.name)}</strong><br><span style="color:#4a5068">${i.colour ? `${e(i.colour)}, ` : ""}quantity ${i.qty}</span></td>
<td align="right" style="${cell};white-space:nowrap">${e(price(i))}</td></tr>`,
    )
    .join("")}</table>
<h2 style="margin:24px 0 6px;font:400 21px Georgia,serif;color:#1d2a4f">${e(c.name)}</h2>
<p style="margin:0"><a href="tel:+91${c.phone}" style="color:#1d2a4f">${c.phone}</a>${c.email ? `<br>${e(c.email)}` : ""}<br>${address.map(e).join("<br>")}</p>
${order.customerNote ? `<p style="margin:16px 0 0;padding:14px 16px;border-radius:12px;background:#fdf0f5"><strong style="font-weight:600">Note:</strong> ${e(order.customerNote)}</p>` : ""}
<p style="margin:20px 0;color:#4a5068">The stock is already held for this order. Send ${e(first)} the final total and how to pay.</p>
${button(open, "Open the order", "#a8265d")}${button(chat, `WhatsApp ${first}`, "#1f7a4d")}
</td></tr></table></td></tr></table></body></html>`;

  return { subject: `New order ${order.number}: ${c.name}, ${total}`.replace(/[\r\n]+/g, " "), html, text, ...(c.email && { reply_to: c.email }) };
}

const config = async (env: Env) => {
  const [key, to, from] = await Promise.all([get(env, "resend_key"), get(env, "alert_to"), get(env, "alert_from")]);
  return { key, to: to ? (JSON.parse(to) as string[]) : [], from: from || TEST_SENDER };
};
export const alertsOn = async (env: Env) => Boolean(await get(env, "resend_key"));

export async function sendOrderAlert(env: Env, orderId: string) {
  const { key, to, from } = await config(env);
  if (!key || !to.length) return;
  const order = await getOrder(env, orderId);
  const result = await send(env, key, { from, to, ...orderMail(env, order) }, `new-order/${order.id}`);
  const event = (what: string) => env.DB.prepare("INSERT INTO order_events (order_id, at, who, what) VALUES (?, ?, 'Website', ?)").bind(order.id, now(), what);
  if (result.ok) {
    await env.DB.batch([env.DB.prepare("UPDATE orders SET alert = 'sent' WHERE id = ?").bind(order.id), event(`Emailed the order to ${to.join(", ")}`), put(env, "alert_error", "")]);
  } else {
    await env.DB.batch([...(result.again ? [] : [env.DB.prepare("UPDATE orders SET alert = '' WHERE id = ?").bind(order.id), event("The order email couldn't be sent. See Settings.")]), put(env, "alert_error", result.reason)]);
  }
}

/** Hourly: emails that didn't get through, for one day. */
export async function retryAlerts(env: Env) {
  const { results } = await env.DB.prepare("SELECT id FROM orders WHERE alert = 'waiting' AND created_at > ? ORDER BY number LIMIT 20").bind(new Date(Date.now() - 86_400_000).toISOString()).all<{ id: string }>();
  for (const { id } of results) await sendOrderAlert(env, id);
}

export async function alertStatus(env: Env) {
  const [{ key, to, from }, error] = await Promise.all([config(env), get(env, "alert_error")]);
  return { connected: Boolean(key), to, from: from === TEST_SENDER ? "" : from, error };
}

/** Saves the key and addresses, and proves they work by sending a test email first. */
export async function saveAlerts(env: Env, input: unknown) {
  const data = parse(
    z.object({
      key: z.string().trim().regex(/^re_\w{10,}$/, "A Resend key starts with re_.").optional(),
      to: z.array(z.email("Check the email addresses.")).min(1, "Add at least one email address.").max(5),
      from: z.union([z.literal(""), z.string().trim().max(120).regex(/^([^<>\r\n]{1,60} <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/, "Write the sender as name@yourdomain.com.")]).default(""),
    }),
    input,
  );
  const key = data.key ?? (await get(env, "resend_key"));
  if (!key) throw new ShopError(400, "Paste the Resend key.");
  const text = "This is a test. New orders from SAAJ's website will arrive here, with the sarees, the customer's details and a WhatsApp button.";
  const result = await send(env, key, { from: data.from || TEST_SENDER, to: data.to, subject: "SAAJ order emails are on", text, html: `<p style="font:16px/1.5 Arial,sans-serif">${escapeHtml(text)}</p>` }, `test/${crypto.randomUUID()}`);
  if (!result.ok) throw new ShopError(400, result.reason, "not_sent");
  await env.DB.batch([put(env, "resend_key", key), put(env, "alert_to", JSON.stringify(data.to)), put(env, "alert_from", data.from), put(env, "alert_error", "")]);
  return alertStatus(env);
}

export async function stopAlerts(env: Env) {
  await env.DB.batch([env.DB.prepare("DELETE FROM settings WHERE key IN ('resend_key','alert_to','alert_from','alert_error')"), env.DB.prepare("UPDATE orders SET alert = '' WHERE alert = 'waiting'")]);
  return alertStatus(env);
}

/** For news and offers: they need SAAJ's own domain, because the test sender only reaches SAAJ itself. */
export async function mailSetup(env: Env) {
  const { key, from } = await config(env);
  return { key, from, ownDomain: from !== TEST_SENDER };
}
