import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { ShopView } from "@/components/shop/ShopView";
import { products } from "@/lib/products";

export const metadata: Metadata = {
  title: "Shop Handloom Sarees Online",
  description: "All handloom sarees from SAAJ, Goa. Filter by colour, fabric and price, see how many pieces are left, and order online. Shipping across India.",
  alternates: { canonical: "/shop" },
};

/** The same page without filters. It is what the built page holds until the browser has read the address. */
function ShopFallback() {
  return (
    <div className="sj-shop">
      <div className="sj-top">
        <h1>All sarees</h1>
      </div>
      <div className="sj-two">
        <div className="sj-filters" aria-hidden />
        <div className="sj-grid">
          {products.map((p, i) => (
            <ProductCard key={p.slug} product={p} priority={i < 2} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<ShopFallback />}>
      <ShopView />
    </Suspense>
  );
}
