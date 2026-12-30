"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { isSoldOut } from "@/components/product/ProductBits";
import { useStore } from "@/components/store/StoreProvider";
import { SearchIcon } from "@/components/ui/Icons";
import { Overlay } from "@/components/ui/Overlay";
import { familiesOf, familyOf, type Family } from "@/lib/colours";
import { whatsappLink } from "@/lib/format";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, type Product } from "@/lib/products";

/** What people also call a colour, in English, Hindi and Marathi or Konkani. */
const ALSO: Partial<Record<Family, string>> = {
  Red: "lal scarlet", Maroon: "wine burgundy", Pink: "rani gulabi rose magenta onion", Orange: "peach apricot rust narangi kesari", Yellow: "haldi mustard lemon peela pivla", Green: "hara hirva bottle mehendi",
  Blue: "peacock royal teal sky neela nila firozi", Navy: "dark blue indigo neela nila", Purple: "jamun jambhla violet aubergine wine baingani", Lilac: "lavender lilac periwinkle", Brown: "chocolate coffee", Cream: "beige off white",
  White: "safed", Grey: "gray", Black: "kala", Gold: "golden zari", Silver: "zari",
};
/** Every word a saree can be found by. Its own colour also brings that colour's other names. */
const wordsOf = (p: Product) =>
  [
    p.name, p.description, p.fabric, p.weave, p.border, p.pallu, p.blousePiece,
    ...p.colours.flatMap((c, i) => [c.name, familyOf(c), i === 0 && ALSO[familyOf(c)]]),
    ...p.collections.map((slug) => collections.find((c) => c.slug === slug)?.name),
  ].filter(Boolean).join(" ").toLowerCase();

export function searchProducts(query: string, products: Product[]) {
  // "saree" and "sarees" are in every search and say nothing.
  const terms = query.toLowerCase().split(/[\s,]+/).filter((t) => t && !/^sar(ee|i)s?$/.test(t));
  if (!terms.length) return query.trim() ? products : [];
  return products.filter((p) => {
    const words = wordsOf(p);
    return terms.every((t) => words.includes(t));
  });
}

const MOST = 8;

export function SearchDialog() {
  const { searchOpen, setSearchOpen } = useStore();
  const { products } = useCatalogue();
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchProducts(query, products), [query, products]);
  const close = useCallback(() => {
    setSearchOpen(false);
    setQuery("");
  }, [setSearchOpen]);

  const newest = useMemo(() => [...products].filter((p) => !isSoldOut(p)).sort((a, b) => a.listedOrder - b.listedOrder).slice(0, 4), [products]);
  const ideas = useMemo(() => [...familiesOf(products, "main").map((f) => f.name), ...new Set(products.map((p) => p.fabric).filter((f): f is string => Boolean(f) && f !== "Handloom"))].slice(0, 14), [products]);
  const typed = query.trim();
  const shown = typed ? results.slice(0, MOST) : newest;

  return (
    <Overlay open={searchOpen} onClose={close} label="Search" variant="top">
      {/* Any link in here leaves the search. */}
      <div className="container-saaj pt-4 pb-10 md:pt-6" onClick={(e) => (e.target as Element).closest('a[href^="/"]') && close()}>
        <form role="search" onSubmit={(e) => e.preventDefault()} className="sj-sline mr-14">
          <SearchIcon size={26} className="shrink-0" />
          <label htmlFor="site-search" className="sr-only">
            Search sarees
          </label>
          <input id="site-search" data-autofocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Colour, fabric or name" autoComplete="off" enterKeyHint="search" />
        </form>
        <div className="sj-quick" role="group" aria-label="Ideas">
          {ideas.map((w) => (
            <button key={w} type="button" aria-pressed={typed.toLowerCase() === w.toLowerCase()} onClick={() => setQuery(w)}>
              {w}
            </button>
          ))}
        </div>

        <div aria-live="polite">
          {typed && results.length > 0 && <p className="mb-4 font-semibold text-ink-soft">{results.length === 1 ? "1 saree" : `${results.length} sarees`}</p>}
          {shown.length > 0 && (
            <div className="sj-grid">
              {shown.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          )}
          {typed && results.length > MOST && (
            <p className="mt-8 text-center">
              <Link href={`/shop?q=${encodeURIComponent(typed)}`} className="btn-primary">
                See all {results.length}
              </Link>
            </p>
          )}
          {typed && results.length === 0 && (
            <div className="sj-empty !pt-3">
              <h2>Nothing for “{typed}” yet</h2>
              <p>Ask us. We may have it at home, or at the next stall.</p>
              <a href={whatsappLink(`Hello SAAJ! Do you have a saree like this: ${typed}`)} target="_blank" rel="noopener noreferrer" className="btn-primary">
                Ask on WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>
    </Overlay>
  );
}
