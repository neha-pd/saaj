"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { MinusIcon, PlusIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { orderMessage, productEnquiryMessage, whatsappLink } from "@/lib/format";
import type { Product } from "@/lib/products";
import { SHOP_ON } from "@/lib/shop-api";
import { Price, isSoldOut } from "./ProductBits";
import { WishlistButton } from "./WishlistButton";

/** Quantity and buying buttons. On phones the saree's own page keeps them in a bar at the thumb (`bar`). */
export function ProductPurchase({ product, bar = false }: { product: Product; bar?: boolean }) {
  const { addToCart, cartLines, setQuickView } = useStore();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const inBag = cartLines.filter((l) => l.item.slug === product.slug).reduce((n, l) => n + l.item.qty, 0);
  const most = Math.max(1, Math.min(10, product.left ?? 10) - inBag);
  const allInBag = product.left != null && inBag >= product.left;

  const ask = (label: string) => (
    <a className="btn-outline w-full" href={whatsappLink(productEnquiryMessage(product))} target="_blank" rel="noopener noreferrer">
      <WhatsAppIcon size={20} className="text-[#1f7a4d]" /> {label}
    </a>
  );

  if (isSoldOut(product)) {
    return (
      <div className="space-y-4">
        <p className="rounded-2xl bg-rose-50 p-4 leading-relaxed text-ink">This saree has sold out. Ask us and we&rsquo;ll tell you if it is coming back.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ask("Ask about it")}
          <WishlistButton slug={product.slug} name={product.name} withLabel />
        </div>
      </div>
    );
  }

  const add = () => {
    addToCart(product.slug, undefined, Math.min(qty, most));
    setQty(1);
  };
  const buttons = (
    <>
      <button type="button" className="btn-outline !px-4" disabled={allInBag} onClick={add}>
        {allInBag ? "In your bag" : "Add to bag"}
      </button>
      {SHOP_ON ? (
        <button
          type="button"
          className="btn-primary !px-4"
          onClick={() => {
            if (!allInBag) addToCart(product.slug, undefined, Math.min(qty, most), { quiet: true });
            setQuickView(null);
            router.push("/checkout");
          }}
        >
          Buy now
        </button>
      ) : (
        <a className="btn-primary !px-4" href={whatsappLink(orderMessage([{ product, qty }]))} target="_blank" rel="noopener noreferrer">
          Buy now
        </a>
      )}
    </>
  );
  const step = "grid size-12 place-items-center rounded-full text-navy-800 transition-colors hover:bg-rose-50 disabled:opacity-35";

  return (
    <div className="space-y-4">
      {most > 1 && (
        <div className="flex items-center justify-between gap-4 sm:justify-start">
          <span id={`qty-${product.slug}`}>Quantity</span>
          <div className="flex items-center rounded-full border border-navy-800/25" role="group" aria-labelledby={`qty-${product.slug}`}>
            <button type="button" className={step} onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="One less">
              <MinusIcon size={18} />
            </button>
            <output className="w-8 text-center text-lg" aria-live="polite">
              {qty}
            </output>
            <button type="button" className={step} onClick={() => setQty((q) => Math.min(most, q + 1))} disabled={qty >= most} aria-label="One more">
              <PlusIcon size={18} />
            </button>
          </div>
        </div>
      )}

      <div className={`grid grid-cols-2 gap-3 ${bar ? "max-lg:hidden" : ""}`}>{buttons}</div>
      {bar && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-sand-300 bg-white px-5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:hidden">
          <p className="sr-only">
            <Price product={product} />
          </p>
          <div className="mx-auto grid max-w-xl grid-cols-2 gap-3">{buttons}</div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {ask("Ask on WhatsApp")}
        <WishlistButton slug={product.slug} name={product.name} withLabel />
      </div>
      <p className="leading-relaxed text-ink-soft">
        {SHOP_ON ? "You don’t pay here. After you order, we message you on WhatsApp with the final total and how to pay." : "We confirm availability, the final price and how to pay on WhatsApp."} Prepaid only.
      </p>
    </div>
  );
}
