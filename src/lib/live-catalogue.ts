"use client";

/**
 * The catalogue the page shows. It starts as the copy built into the page, then
 * switches to the live one (current price and stock) as soon as that arrives.
 */
import { useSyncExternalStore } from "react";
import { products as built, type Product } from "./products";
import { SHOP_ON, api } from "./shop-api";
import type { Offer } from "./account";
import type { SiteContent } from "./site-content";

type Catalogue = {
  products: Product[];
  /** loading: prices may be out of date, so they aren't shown yet. */
  status: "loading" | "live" | "failed";
  ordersOpen: boolean;
  /** What the team set in the dashboard. Missing until the live answer arrives. */
  site?: SiteContent;
  offers: Offer[];
  /** Only while the shop is closed. `team`: this is someone who works here, so everything still works for them. */
  closed?: { opensAt: string; team: boolean };
};

const initial: Catalogue = { products: built, status: SHOP_ON ? "loading" : "live", ordersOpen: true, offers: [] };
let current = initial;
let started = false;
const listeners = new Set<() => void>();

const publish = (next: Catalogue) => {
  current = next;
  listeners.forEach((l) => l());
};

export async function refreshCatalogue() {
  if (!SHOP_ON) return;
  try {
    const data = await api<{ products: Product[]; ordersOpen: boolean; site?: SiteContent; offers?: Offer[]; closed?: Catalogue["closed"] }>("catalogue");
    publish({ products: data.products, ordersOpen: data.ordersOpen, site: data.site, offers: data.offers ?? [], closed: data.closed, status: "live" });
  } catch {
    if (current.status === "loading") publish({ ...current, status: "failed" });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void refreshCatalogue();
    // Coming back to a tab left open for hours should not show yesterday's stock.
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void refreshCatalogue());
  }
  return () => void listeners.delete(listener);
}

export const useCatalogue = () => useSyncExternalStore(subscribe, () => current, () => initial);

const builtSlugs = new Set(built.map((p) => p.slug));
/** Sarees added after the last build have no prebuilt page, so they need an ordinary page load. */
export const hasBuiltPage = (slug: string) => builtSlugs.has(slug);
