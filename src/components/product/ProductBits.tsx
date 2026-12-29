"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { formatPrice } from "@/lib/format";
import { hasBuiltPage, useCatalogue } from "@/lib/live-catalogue";
import type { Product } from "@/lib/products";
import { asset } from "@/lib/asset";

/** The current price. Until the live price arrives it shows a quiet bar, never an old price. */
export function Price({ product }: { product: Product }) {
  const { status } = useCatalogue();
  if (status === "loading") return <span aria-hidden className="inline-block h-[0.8em] w-20 bg-ivory-200" />;
  return formatPrice(product.price);
}

/** Selling price, with the usual price crossed out and the saving, when the team has set one. */
export function PriceLine({ product, large = false }: { product: Product; large?: boolean }) {
  const { status } = useCatalogue();
  const { price, mrp } = product;
  const saving = status !== "loading" && price != null && mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;
  return (
    <span className={`flex flex-wrap items-baseline ${large ? "gap-x-3" : "gap-x-2"}`}>
      <Price product={product} />
      {mrp && saving > 0 && (
        <>
          <span className={`text-ink-soft line-through ${large ? "text-lg" : "text-[0.95rem]"}`}>
            <span className="sr-only">Usual price </span>
            {formatPrice(mrp)}
          </span>
          <span className={`text-rose-700 ${large ? "text-lg" : "text-[0.95rem]"}`}>{saving}% off</span>
        </>
      )}
    </span>
  );
}

export const isSoldOut = (product: Product) => product.left === 0;

export function Availability({ product, className = "" }: { product: Product; className?: string }) {
  const { status } = useCatalogue();
  if (status !== "live" || product.left == null || product.left > 3) return null;
  return (
    <p className={`text-[0.95rem] ${product.left === 0 ? "text-ink-soft" : "text-rose-700"} ${className}`}>
      {product.left === 0 ? "Sold out" : product.left === 1 ? "Only one piece" : `Only ${product.left} left`}
    </p>
  );
}

/** Links to a saree's page, whether it was built with the site or added later. */
export function ProductLink({ slug, ...props }: { slug: string } & Omit<ComponentProps<"a">, "href">) {
  const href = `/products/${slug}`;
  return hasBuiltPage(slug) ? <Link href={href} {...props} /> : <a href={asset(`${href}/`)} {...props} />;
}
