"use client";

import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { FilterIcon } from "@/components/ui/Icons";
import { colourPath, familiesOf, familyOf, type Family } from "@/lib/colours";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, type CollectionSlug } from "@/lib/products";

const chip = (on: boolean) =>
  `flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 whitespace-nowrap transition-colors ${on ? "border-navy-800 bg-navy-800 text-white" : "border-navy-800/20 bg-white text-navy-800 hover:border-navy-800"}`;

/** The sarees of one colour or one collection, with the way to the others. */
export function SareeList({ colour, collection }: { colour?: Family; collection?: CollectionSlug }) {
  const { products, status } = useCatalogue();
  const ranked = [...products].sort((a, b) => a.rank - b.rank);
  const mine = ranked.filter((p) => (colour ? p.colours[0] && familyOf(p.colours[0]) === colour : p.collections.includes(collection!)));
  const none = mine.length === 0;
  const others = colour
    ? familiesOf(products, "main").map((f) => ({ href: `/sarees/${colourPath(f.name)}`, label: f.name, hex: f.hex as string, on: f.name === colour }))
    : collections.map((c) => ({ href: `/collections/${c.slug}`, label: c.name, hex: "", on: c.slug === collection }));

  return (
    <div className="container-saaj pb-16 md:pb-24">
      <nav aria-label={colour ? "Other colours" : "Other collections"} className="rail pb-1">
        {others.map((o) => (
          <Link key={o.href} href={o.href} aria-current={o.on ? "page" : undefined} className={chip(o.on)}>
            {o.hex && <span aria-hidden className="size-4.5 rounded-full ring-1 ring-navy-800/15" style={{ backgroundColor: o.hex }} />}
            {o.label}
          </Link>
        ))}
        <Link href={colour ? `/shop?colour=${colour}` : `/shop?collection=${collection}`} className={chip(false)}>
          <FilterIcon size={18} /> Filter and sort
        </Link>
      </nav>
      {none && status !== "loading" && (
        <p className="mt-8 max-w-xl text-lg text-ink-soft">
          {colour ? `No ${colour.toLowerCase()} sarees right now.` : "Nothing in this collection right now."} New ones come often. Here is everything we have today.
        </p>
      )}
      <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-8 md:grid-cols-3 md:gap-x-5 md:gap-y-12 lg:grid-cols-4">
        {(none ? ranked : mine).map((p, i) => (
          <li key={p.slug}>
            <ProductCard product={p} priority={i < 2} />
          </li>
        ))}
      </ul>
    </div>
  );
}
