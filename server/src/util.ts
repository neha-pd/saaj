/** An error whose message is safe to show to customers and staff. */
export class ShopError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "invalid",
  ) {
    super(message);
  }
}

export const now = () => new Date().toISOString();

/** The date in India, today or some days from now. */
export const indiaDay = (add = 0) => new Date(Date.now() + 330 * 60_000 + add * 86_400_000).toISOString().slice(0, 10);

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Unguessable id, safe in a URL. */
export function randomId(bytes = 16) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...raw)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

// 32 characters with no look-alikes (no I, L, O, U), so one random byte maps evenly.
const CODE_CHARS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** A staff passcode such as 7KQ4-M9TX-2HFD-8WRE-C3VN: 100 random bits, so it can't be guessed. */
export function newPasscode() {
  const raw = crypto.getRandomValues(new Uint8Array(20));
  return [...raw].map((b) => CODE_CHARS[b & 31]).join("").replace(/(.{4})(?=.)/g, "$1-");
}

/** Forgive spaces, dashes, lower case and look-alike letters when a passcode is typed. */
export const cleanPasscode = (typed: string) =>
  typed.toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replace(/[IL]/g, "1");

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** JSON that is safe inside a <script> tag. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function slugify(name: string) {
  return (
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "saree"
  );
}

export async function sameSecret(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}
