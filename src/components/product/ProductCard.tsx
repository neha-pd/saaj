"use client";

import Image from "next/image";
import type { Product } from "@/lib/products";
import { useCatalogue } from "@/lib/live-catalogue";
import { useStore } from "@/components/store/StoreProvider";
import { PlusIcon } from "@/components/ui/Icons";
import { PriceLine, ProductLink, isSoldOut, piecesLeft } from "./ProductBits";
import { WishlistButton } from "./WishlistButton";

const SIZES = "(min-width: 1181px) 25vw, (min-width: 900px) 32vw, 50vw";

/** One saree in a grid. Pointing at it shows the next photo, usually the pallu held open. */
export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { addToCart } = useStore();
  const { status } = useCatalogue();
  const [image, second] = product.images;
  const soldOut = isSoldOut(product);
  const tag = soldOut ? "Sold out" : ((status === "live" && piecesLeft(product)) || product.badge);

  return (
    <article className="sj-card" data-card={product.slug}>
      <div className="sj-phwrap">
        <ProductLink slug={product.slug} className="sj-ph" aria-label={product.name}>
          {image && <Image src={image.src} alt={image.alt} fill priority={priority} sizes={SIZES} className={soldOut ? "opacity-55" : undefined} />}
          {second && <Image src={second.src} alt="" fill sizes={SIZES} />}
        </ProductLink>
        {tag && <span className="sj-tag">{tag}</span>}
        <WishlistButton slug={product.slug} name={product.name} />
        {!soldOut && (
          <button type="button" onClick={(e) => addToCart(product.slug, undefined, 1, { from: e.currentTarget })} aria-label={`Add ${product.name} to your bag`} className="btn-white sj-add max-[899px]:!min-h-0 max-[899px]:!rounded-full max-[899px]:!p-0">
            <PlusIcon size={22} />
            <span>Add to bag</span>
          </button>
        )}
      </div>
      <ProductLink slug={product.slug} tabIndex={-1} className="block">
        <h3>{product.name}</h3>
        {product.fabric && <p className="sj-fab">{product.fabric}</p>}
        <p className="sj-cost">
          <PriceLine product={product} />
        </p>
      </ProductLink>
    </article>
  );
}
