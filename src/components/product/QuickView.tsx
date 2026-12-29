"use client";

import Image from "next/image";
import { useCallback } from "react";
import { getProduct } from "@/lib/products";
import { useCatalogue } from "@/lib/live-catalogue";
import { useStore } from "@/components/store/StoreProvider";
import { Overlay } from "@/components/ui/Overlay";
import { Availability, PriceLine, ProductLink } from "./ProductBits";
import { ProductPurchase } from "./ProductPurchase";

export function QuickView() {
  const { quickView, setQuickView } = useStore();
  const { products } = useCatalogue();
  const product = quickView ? getProduct(quickView, products) : undefined;
  const close = useCallback(() => setQuickView(null), [setQuickView]);

  return (
    <Overlay open={Boolean(product)} onClose={close} label="Quick view">
      {product && (
        <div className="grid md:grid-cols-2">
          <div className="relative aspect-[4/5] bg-ivory-200 md:aspect-auto md:min-h-[38rem]">
            <Image src={product.images[0].src} alt={product.images[0].alt} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover object-top" />
          </div>
          <div className="flex flex-col gap-5 p-6 md:p-10">
            <div>
              <h2 className="pr-10 text-3xl leading-tight">{product.name}</h2>
              <p className="mt-2 text-xl">
                <PriceLine product={product} />
              </p>
              <Availability product={product} className="mt-1" />
            </div>
            {product.description && <p className="leading-relaxed text-ink-soft">{product.description}</p>}
            <ProductPurchase product={product} />
            <ProductLink slug={product.slug} onClick={close} className="link self-start">
              See all details
            </ProductLink>
          </div>
        </div>
      )}
    </Overlay>
  );
}
