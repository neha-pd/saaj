"use client";

import { useCatalogue } from "@/lib/live-catalogue";
import { productsInCollection, type CollectionSlug } from "@/lib/products";

/** "4 sarees", counted from the live catalogue. */
export function SareeCount({ collection }: { collection: CollectionSlug }) {
  const count = productsInCollection(collection, useCatalogue().products).length;
  return count ? `${count} ${count === 1 ? "saree" : "sarees"}` : "New ones soon";
}
