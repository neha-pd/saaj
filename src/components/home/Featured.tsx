"use client";

import { ProductCard } from "@/components/product/ProductCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useCatalogue } from "@/lib/live-catalogue";

/** The four sarees with the lowest "home page order", set in the dashboard. */
export function Featured() {
  const { products } = useCatalogue();
  const featured = [...products].sort((a, b) => a.rank - b.rank).slice(0, 4);
  return (
    <section className="pb-14 md:pb-24" aria-labelledby="sarees-heading">
      <div className="container-saaj">
        <SectionHeading id="sarees-heading" accent="shop" link={{ href: "/shop", label: "See all" }}>
          Now in the
        </SectionHeading>
        <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-10 md:gap-x-5 lg:grid-cols-4">
          {featured.map((p) => (
            <li key={p.slug}>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
