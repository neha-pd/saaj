"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useCatalogue } from "@/lib/live-catalogue";
import { getProduct } from "@/lib/products";
import { site } from "@/lib/site";
import { ProductView } from "./ProductView";

const never = () => () => {};
/** The saree's name comes from the address bar, because this one page stands in for many sarees. */
const slugFromAddress = () => /\/products\/([a-z0-9-]+)/.exec(window.location.pathname)?.[1] ?? "";

export function NewSaree() {
  const slug = useSyncExternalStore(never, slugFromAddress, () => "");
  const name = getProduct(slug, useCatalogue().products)?.name;
  useEffect(() => {
    if (!name) return;
    // Next.js puts this page's own title back a moment after loading, so keep the saree's name on it.
    const title = `${name} | ${site.fullName}`;
    const keep = () => void (document.title !== title && (document.title = title));
    keep();
    const watch = new MutationObserver(keep);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [name]);
  return <ProductView slug={slug} />;
}
