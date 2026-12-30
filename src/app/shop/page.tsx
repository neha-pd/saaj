import type { Metadata } from "next";
import { Suspense } from "react";
import { products } from "@/lib/products";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShopView } from "@/components/shop/ShopView";
import { ProductCard } from "@/components/product/ProductCard";

export const metadata: Metadata = {
  title: "Shop Handloom Sarees Online",
  description: "All handloom sarees from SAAJ, Goa. Filter by colour, price and collection, see how many pieces are left, and order online. Shipping across India.",
  alternates: { canonical: "/shop" },
};

/** Static, unfiltered grid used as the prerendered fallback while filters hydrate. */
function ShopFallback() {
  return (
    <div className="container-saaj pb-24">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 lg:ml-[18rem]">
        {products.map((p) => (
          <li key={p.slug}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ShopPage() {
  return (
    <>
      <PageHeader
        title={<>All <em className="text-rose-600">sarees</em></>}
      />
      <Suspense fallback={<ShopFallback />}>
        <ShopView />
      </Suspense>
    </>
  );
}
