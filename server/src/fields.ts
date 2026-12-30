/** Checks used by several files. Kept apart, so those files don't have to load each other first. */
import { z } from "zod";

/** How customers are grouped: by how many orders they have. */
export const GROUPS = ["everyone", "new", "first", "second", "regular"] as const;
export type Group = (typeof GROUPS)[number];

/** Indian mobile numbers only: accepts +91, 0 and spaces, keeps the 10 digits. */
export const phoneField = z.string().transform((v, ctx) => {
  const digits = v.replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "");
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." });
  return z.NEVER;
});

export const line = (max: number) => z.string().trim().max(max);
/** A picture that is already in the shop. */
export const picture = z.union([z.literal(""), z.string().regex(/^\/(photos|site|ig)\/[\w./-]+$/, "Choose a photo again.")]);
/** A page on our own site ("/shop") or a full https link. Never javascript: or http:. */
export const link = z.union([z.literal(""), z.string().trim().max(500).regex(/^(\/(?!\/)|https:\/\/)\S*$/, "Use a link that starts with https:// or a page such as /shop.")]);
export const day = z.union([z.literal(""), z.iso.date("Choose a date.")]);
