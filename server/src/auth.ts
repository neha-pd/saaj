/**
 * Staff sign-in: email and password, or a long random passcode kept as a way back in.
 * A forgotten password is replaced through a one-time link sent by email.
 */
import { z } from "zod";
import { mailSetup, resend } from "./alerts";
import { parse, type Actor } from "./shop";
import { ShopError, cleanPasscode, escapeHtml, newPasscode, now, randomId, sameSecret, sha256 } from "./util";

const COOKIE = "__Host-saaj_staff";
const DAYS = 30;

type StaffRow = { id: string; name: string; role: "owner" | "staff" };

const emailField = z.string().trim().toLowerCase().pipe(z.email("Check the email address.").max(200));
const passwordField = z.string().min(10, "Use at least 10 characters for the password.").max(200).refine((p) => new Set(p).size >= 5, "Choose a password that's harder to guess.");

/**
 * Slow hash, then mixed with a server-only secret, so a copy of the database alone is useless.
 * The rounds are kept modest because the free plan allows only a few milliseconds of work per request.
 */
async function hashPassword(env: Env, password: string, salt: string) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const slow = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 15_000 }, base, 256);
  const key = await crypto.subtle.importKey("raw", enc.encode(env.APP_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mixed = await crypto.subtle.sign("HMAC", key, slow);
  return `${salt}.${[...new Uint8Array(mixed)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function staffByPassword(env: Env, input: unknown): Promise<StaffRow> {
  const { email, password } = parse(z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().max(200) }), input);
  const row = await env.DB.prepare("SELECT id, name, role, password_hash FROM staff WHERE email = ? AND active = 1 AND email <> ''").bind(email).first<StaffRow & { password_hash: string }>();
  // Does the same work when the email is unknown, so the time taken gives nothing away.
  const salt = row?.password_hash.split(".")[0] || "no-such-person";
  const typed = await hashPassword(env, password, salt);
  if (!row?.password_hash || !(await sameSecret(typed, row.password_hash))) throw new ShopError(401, "That email and password don't match.", "bad_password");
  return { id: row.id, name: row.name, role: row.role };
}

/** For the Gemini page: one box takes a password (with the email) or a passcode (without). */
export const staffBySecret = (env: Env, email: string, secret: string) => (email.trim() ? staffByPassword(env, { email, password: secret }) : staffByPasscode(env, secret));

/** Changes the signed-in person's own email or password, and signs their other devices out. */
export async function saveOwnSignIn(env: Env, me: Actor, input: unknown) {
  const d = parse(z.object({ email: emailField, password: z.union([z.literal(""), passwordField]).default("") }), input);
  await setEmail(env, me.id, d.email);
  if (d.password) await setPassword(env, me.id, d.password);
  return d.password ? startSession(env, me.id) : null;
}

const setEmail = (env: Env, id: string, email: string) =>
  env.DB.prepare("UPDATE staff SET email = ? WHERE id = ?").bind(email, id).run().catch((e: Error) => {
    throw /UNIQUE/.test(e.message) ? new ShopError(409, "Someone else on the team already uses this email.") : e;
  });

async function setPassword(env: Env, id: string, password: string) {
  await env.DB.batch([
    env.DB.prepare("UPDATE staff SET password_hash = ? WHERE id = ?").bind(await hashPassword(env, password, randomId(12)), id),
    env.DB.prepare("DELETE FROM sessions WHERE staff_id = ?").bind(id),
    env.DB.prepare("DELETE FROM staff_links WHERE staff_id = ?").bind(id),
  ]);
}

/* -------------------------------------------------------------- links by email */

const MINUTES = { reset: 30, invite: 3 * 24 * 60 };

async function mailLink(env: Env, staff: { id: string; name: string; email: string }, kind: "reset" | "invite") {
  const { key, from } = await mailSetup(env);
  if (!key) return false;
  const token = randomId(32);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM staff_links WHERE expires_at < ? OR staff_id = ?").bind(now(), staff.id),
    env.DB.prepare("INSERT INTO staff_links (token_hash, staff_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), staff.id, now(), new Date(Date.now() + MINUTES[kind] * 60_000).toISOString()),
  ]);
  const link = `${env.PUBLIC_URL}/dashboard/?reset=${token}`;
  const words = kind === "reset"
    ? { subject: "Choose a new SAAJ dashboard password", say: `Hello ${staff.name}, use this link to choose a new password. It works once, for 30 minutes.`, after: "If you didn't ask for this, ignore this email. Your password stays the same.", button: "Choose a new password" }
    : { subject: "Join the SAAJ dashboard", say: `Hello ${staff.name}, you've been added to SAAJ's dashboard. Use this link to choose your password. It works once, for 3 days.`, after: "If you weren't expecting this, ignore this email.", button: "Choose my password" };
  const html = `<!doctype html><html><body style="margin:0;background:#fbf6f7;font:16px/1.6 Arial,sans-serif;color:#1a2238"><div style="max-width:480px;margin:24px auto;padding:28px;background:#ffffff;border-radius:16px"><p style="margin:0 0 16px;font:400 26px Georgia,serif;color:#1d2a4f">SAAJ</p><p>${escapeHtml(words.say)}</p><p style="margin:24px 0"><a href="${escapeHtml(link)}" style="display:inline-block;padding:14px 26px;border-radius:99px;background:#a8265d;color:#ffffff;font-weight:600;text-decoration:none">${words.button}</a></p><p style="color:#4a5068">${escapeHtml(words.after)}</p></div></body></html>`;
  const sent = await resend(env, key, "/emails", { from, to: [staff.email], subject: words.subject, text: `${words.say}\n\n${link}\n\n${words.after}`, html }, `${kind}/${(await sha256(token)).slice(0, 40)}`);
  return sent.ok;
}

/** Whether or not the email is known, the caller hears the same answer. */
export async function forgotPassword(env: Env, input: unknown, later: (work: Promise<unknown>) => void) {
  const { email } = parse(z.object({ email: emailField }), input);
  if (!(await mailSetup(env)).key) throw new ShopError(409, "Email isn't set up yet. Sign in with your passcode, or ask the owner for a new one.", "no_mail");
  later(
    (async () => {
      const staff = await env.DB.prepare("SELECT id, name, email FROM staff WHERE email = ? AND active = 1").bind(email).first<{ id: string; name: string; email: string }>();
      if (!staff) return;
      // One email every two minutes at most, so nobody can flood an inbox.
      if (await env.DB.prepare("SELECT 1 FROM staff_links WHERE staff_id = ? AND created_at > ?").bind(staff.id, new Date(Date.now() - 120_000).toISOString()).first()) return;
      await mailLink(env, staff, "reset");
    })(),
  );
}

export async function finishReset(env: Env, input: unknown) {
  const { token, password } = parse(z.object({ token: z.string().max(100), password: passwordField }), input);
  // Taken out of the table first: two people opening the same link can't both use it.
  const link = await env.DB.prepare("DELETE FROM staff_links WHERE token_hash = ? AND expires_at > ? RETURNING staff_id").bind(await sha256(token), now()).first<{ staff_id: string }>();
  const staff = link && (await activeStaff(env, link.staff_id));
  if (!staff) throw new ShopError(400, "This link has expired or was already used. Ask for a new one.", "expired");
  await setPassword(env, staff.id, password);
  return staff;
}

export async function limitLogin(env: Env, request: Request) {
  const { success } = await env.LOGIN_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "local" });
  if (!success) throw new ShopError(429, "Too many tries. Wait a minute and try again.", "slow_down");
}

export async function staffByPasscode(env: Env, typed: string): Promise<StaffRow> {
  const staff = await env.DB.prepare("SELECT id, name, role FROM staff WHERE code_hash = ? AND active = 1").bind(await sha256(cleanPasscode(typed))).first<StaffRow>();
  if (!staff) throw new ShopError(401, "That passcode isn't right.", "bad_passcode");
  return staff;
}

export async function startSession(env: Env, staffId: string) {
  const token = randomId(32);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()),
    env.DB.prepare("INSERT INTO sessions (token_hash, staff_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), staffId, new Date(Date.now() + DAYS * 86_400_000).toISOString()),
    env.DB.prepare("UPDATE staff SET last_seen = ? WHERE id = ?").bind(now(), staffId),
  ]);
  return `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86_400}; HttpOnly; Secure; SameSite=Lax`;
}

export const endCookie = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

const sessionToken = (request: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("cookie") ?? "")?.[1];

export async function currentStaff(env: Env, request: Request): Promise<StaffRow | null> {
  const token = sessionToken(request);
  if (!token) return null;
  return env.DB.prepare("SELECT s.id, s.name, s.role FROM sessions x JOIN staff s ON s.id = x.staff_id WHERE x.token_hash = ? AND x.expires_at > ? AND s.active = 1")
    .bind(await sha256(token), now())
    .first<StaffRow>();
}

export async function requireStaff(env: Env, request: Request): Promise<Actor> {
  const staff = await currentStaff(env, request);
  if (!staff) throw new ShopError(401, "Please sign in.", "signed_out");
  return { id: staff.id, label: staff.name, role: staff.role };
}

export function requireOwner(actor: Actor) {
  if (actor.role !== "owner") throw new ShopError(403, "Only the owner can do this.", "owner_only");
}

export async function endSession(env: Env, request: Request) {
  const token = sessionToken(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
}

/** For Gemini: the person must still be active, checked on every request. */
export async function activeStaff(env: Env, id: string) {
  return env.DB.prepare("SELECT id, name, role FROM staff WHERE id = ? AND active = 1").bind(id).first<StaffRow>();
}

const person = z.object({ name: z.string().trim().min(1, "Enter a name.").max(60), role: z.enum(["owner", "staff"]).default("staff"), email: z.union([z.literal(""), emailField]).default("") });

/** Returns the passcode once. Only its hash is kept. */
export async function addStaff(env: Env, input: unknown) {
  const { name, role, email } = parse(person, input);
  if (email && (await env.DB.prepare("SELECT 1 FROM staff WHERE email = ?").bind(email).first())) throw new ShopError(409, "Someone on the team already uses this email.");
  const passcode = newPasscode();
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO staff (id, name, role, email, code_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, name, role, email, await sha256(cleanPasscode(passcode)), now()).run();
  return { id, name, role, passcode };
}

export async function needsSetup(env: Env) {
  return !(await env.DB.prepare("SELECT 1 FROM staff WHERE role = 'owner' AND active = 1").first());
}

/** The very first owner, unlocked by the SETUP_CODE secret. Closed for good once an owner exists. */
export async function setupOwner(env: Env, input: unknown) {
  const { setupCode, name, email, password } = parse(z.object({ setupCode: z.string().min(1, "Enter the setup code.").max(200), name: z.string(), email: z.union([z.literal(""), emailField]).default(""), password: z.union([z.literal(""), passwordField]).default("") }), input);
  if (Boolean(email) !== Boolean(password)) throw new ShopError(400, "Enter both an email and a password.");
  if (!(await needsSetup(env))) throw new ShopError(409, "SAAJ already has an owner. Sign in instead.");
  if (!(await sameSecret(setupCode.trim(), env.SETUP_CODE))) throw new ShopError(401, "That setup code isn't right.", "bad_passcode");
  const owner = await addStaff(env, { name, role: "owner", email });
  if (password) await setPassword(env, owner.id, password);
  return owner;
}

/** Adds someone and, when email works, sends them a link to choose their own password. */
export async function inviteStaff(env: Env, input: unknown) {
  const made = await addStaff(env, input);
  const { email } = parse(person, input);
  return { ...made, invited: email ? await mailLink(env, { id: made.id, name: made.name, email }, "invite") : false };
}

export async function listStaff(env: Env) {
  return (await env.DB.prepare("SELECT id, name, role, email, last_seen AS lastSeen FROM staff WHERE active = 1 ORDER BY role, name").all<{ id: string; name: string; role: string; email: string; lastSeen: string | null }>()).results;
}

export async function newStaffPasscode(env: Env, id: string) {
  const passcode = newPasscode();
  const done = await env.DB.prepare("UPDATE staff SET code_hash = ? WHERE id = ? AND active = 1").bind(await sha256(cleanPasscode(passcode)), id).run();
  if (!done.meta.changes) throw new ShopError(404, "That person isn't on the staff list.");
  await env.DB.prepare("DELETE FROM sessions WHERE staff_id = ?").bind(id).run();
  return { passcode };
}

export async function removeStaff(env: Env, id: string, actor: Actor) {
  if (id === actor.id) throw new ShopError(400, "You can't remove yourself.");
  await env.DB.batch([
    env.DB.prepare("UPDATE staff SET active = 0, email = '', password_hash = '' WHERE id = ?").bind(id),
    env.DB.prepare("DELETE FROM staff_links WHERE staff_id = ?").bind(id),
    env.DB.prepare("DELETE FROM sessions WHERE staff_id = ?").bind(id),
  ]);
}
