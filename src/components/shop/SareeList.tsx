"use client";

import Link from "next/link";
import { FilterIcon } from "@/components/ui/Icons";
import { isSoldOut } from "@/components/product/ProductBits";
import { familiesOf, familyOf, type Family } from "@/lib/colours";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, type CollectionSlug } from "@/lib/products";
import { ColourPicker } from "./ColourPicker";
import { SareeGrid } from "./SareeGrid";

/** The sarees of one colour or one collection, with the way to the others. */
export function SareeList({ colour, collection }: { colour?: Family; collection?: CollectionSlug }) {
  const { products, status } = useCatalogue();
  const ranked = [...products].sort((a, b) => Number(isSoldOut(a)) - Number(isSoldOut(b)) || a.rank - b.rank);
  const mine = ranked.filter((p) => (colour ? p.colours[0] && familyOf(p.colours[0]) === colour : p.collections.includes(collection!)));
  const none = mine.length === 0;

  return (
    <div className="container-saaj pb-[clamp(70px,9vw,120px)]">
      {colour ? (
        <ColourPicker colours={familiesOf(products, "main")} chosen={colour} />
      ) : (
        <nav aria-label="Other collections" className="rail pb-1">
          {collections.map((c) => (
            <Link key={c.slug} href={`/collections/${c.slug}`} aria-current={c.slug === collection ? "page" : undefined} className="sj-chip">
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      <div className="mt-5 mb-5 flex items-center justify-between gap-3">
        <p className="font-semibold text-ink-soft">{none ? "" : `${mine.length} ${mine.length === 1 ? "saree" : "sarees"}`}</p>
        {products.length > 0 && (
          <Link href={none ? "/shop" : colour ? `/shop?colour=${colour}` : `/shop?collection=${collection}`} className="btn-outline !min-h-11 !px-4">
            <FilterIcon size={19} /> Filter and sort
          </Link>
        )}
      </div>
      {none && status !== "loading" && (
        <p className="mb-7 max-w-xl text-lg text-ink-soft">
          {colour ? `No ${colour.toLowerCase()} sarees right now.` : "Nothing in this collection right now."} New ones come often.{products.length > 0 && " Here is everything we have today."}
        </p>
      )}
      <SareeGrid products={none ? ranked : mine} ask={colour ? `${colour.toLowerCase()} ` : ""} />
    </div>
  );
}
