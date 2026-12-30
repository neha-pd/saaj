"use client";

import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { FilterIcon } from "@/components/ui/Icons";
import { ColourPicker } from "./ColourPicker";
import { familiesOf, familyOf, type Family } from "@/lib/colours";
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

  return (
    <div className="container-saaj pb-16 md:pb-24">
      {colour ? (
        <ColourPicker colours={familiesOf(products, "main")} chosen={colour} />
      ) : (
        <nav aria-label="Other collections" className="rail pb-1">
          {collections.map((c) => (
            <Link key={c.slug} href={`/collections/${c.slug}`} aria-current={c.slug === collection ? "page" : undefined} className={chip(c.slug === collection)}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      <div className="mt-5 flex items-center justify-between gap-3 md:mt-7">
        <p className="text-ink-soft">{none ? "" : `${mine.length} ${mine.length === 1 ? "saree" : "sarees"}`}</p>
        <Link href={colour ? `/shop?colour=${colour}` : `/shop?collection=${collection}`} className={chip(false)}>
          <FilterIcon size={18} /> Filter and sort
        </Link>
      </div>
      {none && status !== "loading" && (
        <p className="mt-8 max-w-xl text-lg text-ink-soft">
          {colour ? `No ${colour.toLowerCase()} sarees right now.` : "Nothing in this collection right now."} New ones come often. Here is everything we have today.
        </p>
      )}
      <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-6 md:grid-cols-3 md:gap-x-5 md:gap-y-12 lg:grid-cols-4">
        {(none ? ranked : mine).map((p, i) => (
          <li key={p.slug}>
            <ProductCard product={p} priority={i < 2} />
          </li>
        ))}
      </ul>
    </div>
  );
}
