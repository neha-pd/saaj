/** Staff sign-in: a long random passcode per person, then a session cookie. */
import { z } from "zod";
import { parse, type Actor } from "./shop";
import { ShopError, cleanPasscode, newPasscode, now, randomId, sameSecret, sha256 } from "./util";

const COOKIE = "__Host-saaj_staff";
const DAYS = 30;

type StaffRow = { id: string; name: string; role: "owner" | "staff" };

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

const person = z.object({ name: z.string().trim().min(1, "Enter a name.").max(60), role: z.enum(["owner", "staff"]).default("staff") });

/** Returns the passcode once. Only its hash is kept. */
export async function addStaff(env: Env, input: unknown) {
  const { name, role } = parse(person, input);
  const passcode = newPasscode();
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO staff (id, name, role, code_hash, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, name, role, await sha256(cleanPasscode(passcode)), now()).run();
  return { id, name, role, passcode };
}

export async function needsSetup(env: Env) {
  return !(await env.DB.prepare("SELECT 1 FROM staff WHERE role = 'owner' AND active = 1").first());
}

/** The very first owner, unlocked by the SETUP_CODE secret. Closed for good once an owner exists. */
export async function setupOwner(env: Env, input: unknown) {
  const { setupCode, name } = parse(z.object({ setupCode: z.string().min(1, "Enter the setup code.").max(200), name: z.string() }), input);
  if (!(await needsSetup(env))) throw new ShopError(409, "SAAJ already has an owner. Sign in instead.");
  if (!(await sameSecret(setupCode.trim(), env.SETUP_CODE))) throw new ShopError(401, "That setup code isn't right.", "bad_passcode");
  return addStaff(env, { name, role: "owner" });
}

export async function listStaff(env: Env) {
  return (await env.DB.prepare("SELECT id, name, role, active, last_seen AS lastSeen FROM staff WHERE active = 1 ORDER BY role, name").all<{ id: string; name: string; role: string; active: number; lastSeen: string | null }>()).results;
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
    env.DB.prepare("UPDATE staff SET active = 0 WHERE id = ?").bind(id),
    env.DB.prepare("DELETE FROM sessions WHERE staff_id = ?").bind(id),
  ]);
}
