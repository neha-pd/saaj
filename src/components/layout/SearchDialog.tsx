"use client";

import Image from "next/image";
import Link from "next/link";
import { useCatalogue } from "@/lib/live-catalogue";
import { useCallback, useMemo, useState } from "react";
import { collections, type Product } from "@/lib/products";
import { Price, ProductLink } from "@/components/product/ProductBits";
import { useStore } from "@/components/store/StoreProvider";
import { Overlay } from "@/components/ui/Overlay";
import { SearchIcon } from "@/components/ui/Icons";
import { familyOf } from "@/lib/colours";

export function searchProducts(query: string, products: Product[]) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return products.filter((p) => {
    const haystack = [
      p.name,
      p.description,
      p.fabric,
      p.weave,
      ...p.colours.flatMap((c) => [c.name, familyOf(c)]),
      ...p.collections.map((slug) => collections.find((c) => c.slug === slug)?.name),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

export function SearchDialog() {
  const { searchOpen, setSearchOpen } = useStore();
  const [query, setQuery] = useState("");
  const { products } = useCatalogue();
  const results = useMemo(() => searchProducts(query, products), [query, products]);
  const close = useCallback(() => {
    setSearchOpen(false);
    setQuery("");
  }, [setSearchOpen]);

  return (
    <Overlay open={searchOpen} onClose={close} label="Search" variant="top">
      <div className="container-saaj py-8 md:py-12">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="pr-12">
          <label htmlFor="site-search" className="sr-only">
            Search sarees
          </label>
          <div className="flex items-center gap-3 border-b-2 border-navy-800 pb-3">
            <SearchIcon size={24} className="text-navy-800" />
            <input
              id="site-search"
              data-autofocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Navy, festive, buti"
              className="w-full bg-transparent font-display text-2xl text-navy-800 placeholder:text-ink-soft/50 focus:outline-none md:text-4xl"
              autoComplete="off"
            />
          </div>
        </form>

        <div className="mt-8 max-h-[55vh] overflow-y-auto" aria-live="polite">
          {query && results.length === 0 && (
            <p className="text-ink-soft">
              Nothing matches “{query}” yet. Ask us on WhatsApp, new sarees come often.
            </p>
          )}
          {results.length > 0 && (
            <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
              {results.map((p) => (
                <li key={p.slug}>
                  <ProductLink slug={p.slug} onClick={close} className="group block">
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-ivory-200">
                      <Image src={p.images[0].src} alt={p.images[0].alt} fill sizes="200px" className="object-cover object-top" />
                    </div>
                    <p className="mt-2 font-medium leading-snug text-navy-800">{p.name}</p>
                    <p className="text-ink-soft">
                      <Price product={p} />
                    </p>
                  </ProductLink>
                </li>
              ))}
            </ul>
          )}
          {!query && (
            <div>
              <p className="mb-3 text-ink-soft">Collections</p>
              <ul className="flex flex-wrap gap-2">
                {collections.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/shop?collection=${c.slug}`}
                      onClick={close}
                      className="flex min-h-11 items-center rounded-full border border-navy-800/20 px-4 text-navy-800 transition-colors hover:border-navy-800"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Overlay>
  );
}
