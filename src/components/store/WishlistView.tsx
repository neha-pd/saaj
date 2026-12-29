"use client";

import Link from "next/link";
import { getProduct, type Product } from "@/lib/products";
import { useCatalogue } from "@/lib/live-catalogue";
import { ProductCard } from "@/components/product/ProductCard";
import { useStore } from "./StoreProvider";

export function WishlistView() {
  const { wishlist } = useStore();
  const { products } = useCatalogue();
  const items = wishlist.map((slug) => getProduct(slug, products)).filter((p): p is Product => Boolean(p));

  if (!items.length) {
    return (
      <div className="container-saaj min-h-[35vh] pb-24">
        <p className="text-ink-soft">Tap the heart on any saree to keep it here.</p>
        <Link href="/shop" className="btn-primary mt-8">
          See all sarees
        </Link>
      </div>
    );
  }

  return (
    <div className="container-saaj pb-24">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4">
        {items.map((p) => (
          <li key={p.slug}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
