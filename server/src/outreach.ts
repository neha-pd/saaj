/**
 * News and offers by email, only to customers who said yes.
 *
 * Resend's free plan sends 100 emails a day, and order alerts need some of those. So a message goes
 * out at 80 a day at most, and the hourly job carries on until everyone has it.
 */
import { z } from "zod";
import { mailSetup, resend } from "./alerts";
import { GROUPS, groupOf, listCustomers, stopKey, type Group } from "./customers";
import { parse, type Actor } from "./shop";
import { ShopError, escapeHtml, now, randomId } from "./util";

const PER_DAY = 80;
const day = () => new Date().toISOString().slice(0, 10); // Resend counts days in UTC

const link = z.union([z.literal(""), z.string().trim().max(500).regex(/^(\/(?!\/)|https:\/\/)\S*$/, "Use a link that starts with https:// or a page such as /shop.")]);
const message = z.object({
  audience: z.enum(GROUPS), subject: z.string().trim().min(3, "Write a subject.").max(120), body: z.string().trim().min(5, "Write the message.").max(3000),
  photo: z.union([z.literal(""), z.string().regex(/^\/(photos|site|ig)\/[\w./-]+$/)]).default(""), link: link.default(""), linkLabel: z.string().trim().max(30).default(""),
});

type Message = { id: string; subject: string; body: string; photo: string; link: string; link_label: string };
type Person = { id: string; name: string; email: string };

const absolute = (env: Env, path: string) => (path.startsWith("/") ? `${env.PUBLIC_URL}${path}` : path);

export async function messageMail(env: Env, m: Message, p: Person) {
  const e = escapeHtml;
  const first = p.name.split(" ")[0] || "there";
  const words = m.body.replaceAll("{name}", first);
  const stop = `${env.PUBLIC_URL}/unsubscribe/?c=${p.id}&k=${await stopKey(env, p.id)}`;
  const photo = m.photo ? absolute(env, m.photo.startsWith("/site/") ? m.photo.replace(/\.webp$/, "-828.webp") : `${m.photo}?w=1200`) : "";
  const target = m.link ? absolute(env, m.link) : "";
  return {
    subject: m.subject.replaceAll("{name}", first).replace(/[\r\n]+/g, " "),
    text: `${words}${target ? `\n\n${m.link_label || "See it"}: ${target}` : ""}\n\nSAAJ, Sanquelim, Goa\nStop these emails: ${stop}`,
    html: `<!doctype html><html><body style="margin:0;background:#fbf6f7;font:17px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1a2238"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden"><tr><td align="center" style="padding:22px;font:400 26px Georgia,serif;letter-spacing:2px;color:#1d2a4f">SAAJ</td></tr>${photo ? `<tr><td><img src="${e(photo)}" width="560" alt="" style="display:block;width:100%;height:auto"></td></tr>` : ""}<tr><td style="padding:28px"><h1 style="margin:0 0 14px;font:400 28px/1.2 Georgia,serif;color:#1d2a4f">${e(m.subject.replaceAll("{name}", first))}</h1>${words.split(/\n{2,}/).map((t) => `<p style="margin:0 0 14px">${e(t).replaceAll("\n", "<br>")}</p>`).join("")}${target ? `<p style="margin:22px 0 6px"><a href="${e(target)}" style="display:inline-block;padding:14px 28px;border-radius:99px;background:#a8265d;color:#ffffff;font-weight:600;text-decoration:none">${e(m.link_label || "See it")}</a></p>` : ""}</td></tr></table><p style="margin:18px 0;font-size:14px;color:#4a5068">You get this because you asked SAAJ for news and offers.<br><a href="${e(stop)}" style="color:#4a5068">Stop these emails</a></p></td></tr></table></body></html>`,
    headers: { "List-Unsubscribe": `<${env.PUBLIC_URL}/api/stop-offers?c=${p.id}&k=${await stopKey(env, p.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

export async function sendMessage(env: Env, input: unknown, actor: Actor) {
  const d = parse(message, input);
  if (d.linkLabel && !d.link) throw new ShopError(400, "Add the link the button should open.");
  const setup = await mailSetup(env);
  if (!setup.key) throw new ShopError(409, "Set up email in Settings first.", "no_mail");
  if (!setup.ownDomain) throw new ShopError(409, "Resend only sends to customers once you add your own domain there. Until then, use the WhatsApp list.", "no_domain");
  const { customers } = await listCustomers(env, { group: d.audience });
  const to = customers.filter((c) => c.wantsOffers && c.email);
  if (!to.length) throw new ShopError(409, "Nobody in this group has said yes to offers and given an email yet.", "nobody");
  const id = randomId(10);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO messages (id, audience, subject, body, photo, link, link_label, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, d.audience, d.subject, d.body, d.photo, d.link, d.linkLabel, actor.label, now()),
    ...to.map((c) => env.DB.prepare("INSERT INTO message_sends (message_id, customer_id) VALUES (?, ?)").bind(id, c.id)),
  ]);
  await sendWaiting(env);
  return listMessages(env);
}

/** Sends what today's limit still allows. Runs after each new message and every hour. */
export async function sendWaiting(env: Env) {
  const setup = await mailSetup(env);
  if (!setup.key || !setup.ownDomain) return;
  const used = (await env.DB.prepare("SELECT count FROM usage WHERE day = ? AND who = 'mail'").bind(day()).first<{ count: number }>())?.count ?? 0;
  const { results } = await env.DB.prepare(
    `SELECT m.*, c.id AS cid, c.name, c.email FROM message_sends s JOIN messages m ON m.id = s.message_id JOIN customers c ON c.id = s.customer_id
     WHERE s.status = 'waiting' AND c.wants_offers = 1 AND c.email <> '' ORDER BY m.created_at, c.id LIMIT ?`,
  ).bind(Math.max(0, PER_DAY - used)).all<Message & { cid: string; name: string; email: string }>();
  if (!results.length) return;
  const mails = await Promise.all(results.map(async (r) => ({ from: setup.from, to: [r.email], ...(await messageMail(env, r, { id: r.cid, name: r.name, email: r.email })) })));
  const answer = await resend(env, setup.key, "/emails/batch", mails, `offers/${results[0].id}/${results[0].cid}/${results.length}`);
  if (!answer.ok && answer.again) return;
  const status = answer.ok ? "sent" : "failed";
  await env.DB.batch([
    ...results.map((r) => env.DB.prepare("UPDATE message_sends SET status = ?, sent_at = ? WHERE message_id = ? AND customer_id = ?").bind(status, now(), r.id, r.cid)),
    env.DB.prepare("INSERT INTO usage (day, who, count) VALUES (?1, 'mail', ?2) ON CONFLICT (day, who) DO UPDATE SET count = count + ?2").bind(day(), answer.ok ? results.length : 0),
  ]);
}

export async function listMessages(env: Env) {
  const [{ results }, setup] = await Promise.all([
    env.DB.prepare(
      `SELECT m.id, m.audience, m.subject, m.created_by AS createdBy, m.created_at AS createdAt, SUM(s.status = 'sent') AS sent, SUM(s.status = 'waiting') AS waiting, SUM(s.status = 'failed') AS failed
       FROM messages m LEFT JOIN message_sends s ON s.message_id = m.id GROUP BY m.id ORDER BY m.created_at DESC LIMIT 50`,
    ).all<{ id: string; audience: Group; subject: string; createdBy: string; createdAt: string; sent: number; waiting: number; failed: number }>(),
    mailSetup(env),
  ]);
  return { canEmail: Boolean(setup.key && setup.ownDomain), messages: results };
}
export { groupOf };
