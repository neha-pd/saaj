"use client";

/** Small pieces shared by the pages that decide what customers see: Website, Sarees, Instagram and Posters. */
import { memo, useState } from "react";
import type { HomeContent } from "@/lib/home-content";
import type { Notice, SiteContent } from "@/lib/site-content";
import type { TopPoster } from "@/lib/top-posters";
import type { Photo, Saree } from "./types";
import { input, inr } from "./ui";

/** `own`: SAAJ's own photo of the saree. The website says so on the photo. */
export type SareePhoto = Photo & { own?: boolean };
export type FullSaree = Omit<Saree, "photos" | "border" | "pallu"> & { border: string; pallu: string; photos: SareePhoto[] };

export type AdminReel = { id: string; code: string; title: string; tags: string[]; poster: string; hidden: boolean; guessed: boolean; placed: string; past: boolean; plays: boolean; uploaded: boolean; postedAt: string; /** Slug of the saree it shows. */ saree?: string };
export type InstagramStatus = { connected: boolean; username: string; error: string; syncedAt: string; groups: { tag: string; label: string }[]; byWords: boolean; reels: AdminReel[] };

export type NoticeEntry = Notice & { active: boolean; over: boolean };
export type PosterEntry = TopPoster & { state: "showing" | "off" | "over" | "waiting" };
export type AdminSite = Omit<SiteContent, "notices" | "home" | "posters"> & { notices: NoticeEntry[]; home: HomeContent; posters: PosterEntry[] };

export const priceOf = (s: Pick<Saree, "price">) => (s.price == null ? "Price on request" : inr(s.price));
/** A small picture that uses the 480 px copy, wherever the photo lives. */
export const CLOTH = "object-cover";

/** On or off, in words and in colour. */
export function Switch({ on, label, onChange, disabled, bare = false }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean; /** Only the switch: the words beside it already say what it is. */ bare?: boolean }) {
  return (
    <button type="button" className={`dh-sw ${bare ? "!w-auto" : ""}`} aria-pressed={on} aria-label={bare ? label : undefined} disabled={disabled} onClick={() => onChange(!on)}>
      <i />
      {!bare && <span>{label}</span>}
    </button>
  );
}

/**
 * A list to choose one saree from. With hundreds of sarees and many lists on one page, each list
 * holds only its own choice until someone goes to open it.
 */
export const SareeSelect = memo(function SareeSelect({ id, value, sarees, none, onPick, disabled, label }: {
  id?: string; value: string; sarees: FullSaree[]; /** Words for "no saree". Left out when one must be chosen. */ none?: string; onPick: (slug: string) => void; disabled?: boolean; /** Only when there is no visible label. */ label?: string;
}) {
  const [all, setAll] = useState(false);
  const mine = sarees.find((s) => s.slug === value);
  const open = () => setAll(true);
  const words = (s: FullSaree) => `${s.name}, ${priceOf(s)}${s.hidden ? " (hidden)" : s.stock === 0 ? " (sold out)" : ""}`;
  return (
    <select id={id} aria-label={label} className={input} value={value} disabled={disabled} onPointerDown={open} onFocus={open} onChange={(e) => onPick(e.target.value)}>
      {none !== undefined && <option value="">{none}</option>}
      {value && !mine && <option value={value}>This saree was deleted</option>}
      {all ? sarees.map((s) => <option key={s.slug} value={s.slug}>{words(s)}</option>) : mine && <option value={mine.slug}>{words(mine)}</option>}
    </select>
  );
});
