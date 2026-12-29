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
