"use client";

import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Swatch } from "@/components/layout/ShopPanel";
import { ProductCard } from "@/components/product/ProductCard";
import { CLOTH } from "@/components/shop/ColourPicker";
import { Motif } from "@/components/ui/Motif";
import { colourPath, familiesOf, familyOf, type Family } from "@/lib/colours";
import { useCatalogue } from "@/lib/live-catalogue";
import type { Product } from "@/lib/products";
import { useShownHome } from "./shown";

const SHOWN = 8;
const own = (p: Product) => (p.colours[0] ? familyOf(p.colours[0]) : null);
const soldOutLast = (a: Product, b: Product) => Number(a.left === 0) - Number(b.left === 0) || a.listedOrder - b.listedOrder;

/** The newest sarees, or the ones the team picked. A cloth swatch shows that colour's sarees in the same place. */
export function Fresh() {
  const { products } = useCatalogue();
  const { freshTitle, freshPicks } = useShownHome();
  const [picked, setPicked] = useState<Family | null>(null);
  const [gliding, setGliding] = useState(false);

  const colours = familiesOf(products, "main");
  // The last saree of a colour can sell out or be hidden while the page is open.
  const colour = picked && colours.some((c) => c.name === picked) ? picked : null;
  const newest = [...products].sort(soldOutLast);
  const chosen = freshPicks.flatMap((slug) => products.find((p) => p.slug === slug) ?? []);
  const all = colour ? newest.filter((p) => own(p) === colour) : [...chosen, ...newest.filter((p) => !chosen.includes(p))];
  const word = colour?.toLowerCase();

  // Cards glide to their new places where the browser can do it.
  const pick = (name: Family) => {
    const next = colour === name ? null : name;
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setPicked(next);
    flushSync(() => setGliding(true));
    document.startViewTransition(() => flushSync(() => setPicked(next))).finished.finally(() => setGliding(false));
  };

  if (!products.length) return null;
  return (
    <section className="sj-sec" aria-labelledby="fresh-heading">
      <div className="sj-top sj-mid">
        <Motif />
        <h2 id="fresh-heading" className="h-section">
          {freshTitle}
        </h2>
      </div>
      {colours.length > 1 && (
        <div role="group" aria-label="Show one colour" className="sj-dots">
          {colours.map(({ name }) => (
            <button key={name} type="button" aria-pressed={colour === name} onClick={() => pick(name)} className="sj-dot">
              <Swatch src={CLOTH[name]} />
              {name}
            </button>
          ))}
        </div>
      )}
      <ul id="homegrid" aria-live="polite" className="sj-grid">
        {all.slice(0, SHOWN).map((p) => (
          <li key={p.slug} style={gliding ? { viewTransitionName: `fresh-${p.slug}` } : undefined}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
      <div className="sj-more">
        <Link href={colour ? `/sarees/${colourPath(colour)}` : "/shop?sort=newest"} className="btn-outline">
          See all {products.length > SHOWN || colour ? all.length : ""} {word ? `${word} ` : ""}sarees
        </Link>
      </div>
    </section>
  );
}
