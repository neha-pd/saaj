"use client";

import { ProductCard } from "@/components/product/ProductCard";
import { Reveal } from "@/components/ui/Reveal";
import { useCatalogue } from "@/lib/live-catalogue";

/** The four sarees with the lowest "featured order", set in the dashboard. */
export function Featured() {
  const { products } = useCatalogue();
  const featured = [...products].sort((a, b) => a.rank - b.rank).slice(0, 4);
  return (
    <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:gap-x-6 lg:grid-cols-4">
      {featured.map((p, i) => (
        <li key={p.slug}>
          <Reveal delay={i * 90}>
            <ProductCard product={p} />
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
