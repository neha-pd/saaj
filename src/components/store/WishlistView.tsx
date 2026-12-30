"use client";

import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { useCatalogue } from "@/lib/live-catalogue";
import { getProduct, type Product } from "@/lib/products";
import { useStore } from "./StoreProvider";

export function WishlistView() {
  const { wishlist, ready } = useStore();
  const { products } = useCatalogue();
  const items = wishlist.map((slug) => getProduct(slug, products)).filter((p): p is Product => Boolean(p));

  return (
    <div className="sj-shop min-h-[60vh]">
      <h1>Saved sarees</h1>
      {items.length > 0 ? (
        <>
          <p className="sj-count mt-3">{items.length === 1 ? "1 saree" : `${items.length} sarees`}</p>
          <div className="sj-grid">
            {items.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </>
      ) : (
        ready && (
          <div className="sj-empty">
            <h2>Nothing saved yet</h2>
            <p>Tap the heart on any saree to keep it here while you decide.</p>
            <Link href="/shop" className="btn-primary">
              See all sarees
            </Link>
          </div>
        )
      )}
    </div>
  );
}
