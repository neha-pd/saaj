"use client";

import Image from "next/image";
import type { Product } from "@/lib/products";
import { useStore } from "@/components/store/StoreProvider";
import { BagIcon } from "@/components/ui/Icons";
import { Availability, PriceLine, ProductLink, isSoldOut } from "./ProductBits";
import { WishlistButton } from "./WishlistButton";

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { addToCart, setQuickView } = useStore();
  const [image, second] = product.images;
  const soldOut = isSoldOut(product);

  return (
    <article className="group relative">
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-ivory-200">
        <ProductLink slug={product.slug} tabIndex={-1} aria-hidden className="absolute inset-0">
          <Image
            src={image.src}
            alt={image.alt}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 24vw, (min-width: 640px) 33vw, 46vw"
            className={`object-cover object-top transition duration-500 ease-[var(--ease-silk)] group-hover:scale-[1.02] ${soldOut ? "opacity-60" : ""}`}
          />
          {/* On a computer, pointing at the card shows the next photo. */}
          {second && (
            <Image src={second.src} alt="" fill sizes="(min-width: 1024px) 24vw, 1px" className="hidden object-cover opacity-0 transition-opacity duration-300 lg:block lg:group-hover:opacity-100" />
          )}
        </ProductLink>
        {(soldOut || product.badge) && <span className="absolute top-2.5 left-2.5 rounded-full bg-white px-3 py-1 text-sm font-medium text-navy-800">{soldOut ? "Sold out" : product.badge}</span>}
        <WishlistButton slug={product.slug} name={product.name} className="absolute top-1.5 right-1.5" />
        {!soldOut && (
          <button
            type="button"
            onClick={() => addToCart(product.slug)}
            aria-label={`Add ${product.name} to your bag`}
            className="absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full bg-white text-navy-800 transition-colors hover:bg-rose-600 hover:text-white active:scale-95"
          >
            <BagIcon size={21} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setQuickView(product.slug)}
          className="absolute bottom-2.5 left-2.5 hidden min-h-11 rounded-full bg-white px-5 text-[0.95rem] font-medium text-navy-800 opacity-0 transition-opacity duration-200 group-hover:opacity-100 hover:bg-rose-50 focus-visible:opacity-100 lg:block"
        >
          Quick look
        </button>
      </div>
      <h3 className="mt-3 !font-sans text-base leading-snug !font-medium !tracking-normal md:text-[1.05rem]">
        <ProductLink slug={product.slug} className="transition-colors hover:text-rose-600">
          {product.name}
        </ProductLink>
      </h3>
      <p className="mt-1 text-base text-ink">
        <PriceLine product={product} />
      </p>
      {!soldOut && <Availability product={product} className="mt-0.5" />}
    </article>
  );
}
