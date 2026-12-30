"use client";

import { useSyncExternalStore } from "react";
import { HOME, type HomeContent } from "@/lib/home-content";
import type { Product } from "@/lib/products";
import { useHome } from "@/lib/site-content";

const never = () => () => {};
/** False while the built page wakes up, true right after. */
export const useAwake = () => useSyncExternalStore(never, () => true, () => false);

/**
 * The home page's content, safe for the first draw. The page is built with the built-in content, and the server
 * writes only the team's first screen into it (server/src/pages.ts), so the first draw uses exactly those two.
 */
export function useShownHome(): HomeContent {
  const home = useHome();
  const awake = useAwake();
  return awake ? home : { ...HOME, photo: home.photo, title: home.title, text: home.text, button: home.button, buttonLink: home.buttonLink };
}

export type Fabric = { name: string; count: number; saree: Product };

/** The fabrics in the shop, most sarees first, each with a saree for its picture. Plain "Handloom" says nothing, so it isn't one. */
export function fabricsOf(products: Product[], { fabricPictures, fabricsOff }: Pick<HomeContent, "fabricPictures" | "fabricsOff">): Fabric[] {
  const found = new Map<string, Product[]>();
  for (const p of products) {
    const name = p.fabric?.trim();
    if (!name || /^handloom$/i.test(name) || fabricsOff.includes(name) || !p.images[0]) continue;
    found.set(name, [...(found.get(name) ?? []), p]);
  }
  return [...found]
    .map(([name, list]) => {
      const best = [...list].sort((a, b) => Number(a.left === 0) - Number(b.left === 0) || a.rank - b.rank)[0];
      return { name, count: list.length, saree: products.find((p) => p.slug === fabricPictures[name] && p.images[0]) ?? best };
    })
    .sort((a, b) => b.count - a.count || a.saree.rank - b.saree.rank);
}

export const fabricLink = (name: string) => `/shop?fabric=${encodeURIComponent(name)}`;
export const sarees = (n: number) => `${n} ${n === 1 ? "saree" : "sarees"}`;
