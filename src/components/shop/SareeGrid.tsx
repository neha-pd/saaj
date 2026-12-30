"use client";

import { useLayoutEffect, useRef } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { whatsappLink } from "@/lib/format";
import type { Product } from "@/lib/products";

/** Sarees in rows. The last row ends with a question to SAAJ that fills whatever is left of it. */
export function SareeGrid({ products, ask = "" }: { products: Product[]; ask?: string }) {
  const grid = useRef<HTMLDivElement>(null);
  const n = products.length;
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const fill = () => {
      const columns = getComputedStyle(el).gridTemplateColumns.split(" ").length;
      el.style.setProperty("--k", String(columns - (n % columns)));
    };
    fill();
    const watch = new ResizeObserver(fill);
    watch.observe(el);
    return () => watch.disconnect();
  }, [n]);

  return (
    <div ref={grid} className="sj-grid">
      {products.map((p, i) => (
        <ProductCard key={p.slug} product={p} priority={i < 2} />
      ))}
      <aside className="sj-askcard">
        <h3>Looking for something else?</h3>
        <p>Tell us the colour or fabric. We&rsquo;ll look for it.</p>
        <a href={whatsappLink(`Hello SAAJ! I'm looking for a ${ask}saree. `)} target="_blank" rel="noopener noreferrer" className="btn-primary">
          Ask on WhatsApp
        </a>
      </aside>
    </div>
  );
}
