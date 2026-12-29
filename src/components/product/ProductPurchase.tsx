"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Product } from "@/lib/products";
import { orderMessage, productEnquiryMessage, whatsappLink } from "@/lib/format";
import { useStore } from "@/components/store/StoreProvider";
import { MinusIcon, PlusIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { SHOP_ON } from "@/lib/shop-api";
import { isSoldOut } from "./ProductBits";
import { WishlistButton } from "./WishlistButton";

export function ProductPurchase({ product, compact = false }: { product: Product; compact?: boolean }) {
  const { addToCart, cartLines, setQuickView } = useStore();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const soldOut = isSoldOut(product);
  const inBag = cartLines.filter((l) => l.item.slug === product.slug).reduce((n, l) => n + l.item.qty, 0);
  const most = Math.max(1, Math.min(10, product.left ?? 10) - inBag);
  const allInBag = product.left != null && inBag >= product.left;

  if (soldOut) {
    return (
      <div className="space-y-4">
        <p className="border border-sand-300 bg-ivory-100 px-4 py-3 text-sm text-ink-soft">
          This saree has sold out. Ask us on WhatsApp and we&rsquo;ll tell you if it is coming back.
        </p>
        <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-[1fr_auto]"}`}>
          <a className="btn-whatsapp" href={whatsappLink(productEnquiryMessage(product))} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={18} /> Ask about this saree
          </a>
          {!compact && <WishlistButton slug={product.slug} name={product.name} withLabel />}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="eyebrow text-ink-soft" id={`qty-${product.slug}`}>
          Quantity
        </span>
        <div className="flex items-center border border-sand-300" role="group" aria-labelledby={`qty-${product.slug}`}>
          <button
            type="button"
            className="grid size-11 place-items-center text-navy-800 hover:bg-ivory-200 disabled:opacity-40"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="Decrease quantity"
          >
            <MinusIcon size={16} />
          </button>
          <output className="w-10 text-center text-sm" aria-live="polite">
            {qty}
          </output>
          <button
            type="button"
            className="grid size-11 place-items-center text-navy-800 hover:bg-ivory-200 disabled:opacity-40"
            onClick={() => setQty((q) => Math.min(most, q + 1))}
            disabled={qty >= most}
            aria-label="Increase quantity"
          >
            <PlusIcon size={16} />
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          className="btn-primary"
          disabled={allInBag}
          onClick={() => {
            addToCart(product.slug, undefined, Math.min(qty, most));
            setQty(1);
          }}
        >
          {allInBag ? "In your bag" : "Add to bag"}
        </button>
        {SHOP_ON ? (
          <button
            type="button"
            className="btn-gold"
            onClick={() => {
              if (!allInBag) addToCart(product.slug, undefined, Math.min(qty, most), { quiet: true });
              setQuickView(null);
              router.push("/checkout");
            }}
          >
            Buy now
          </button>
        ) : (
          <a className="btn-gold" href={whatsappLink(orderMessage([{ product, qty }]))} target="_blank" rel="noopener noreferrer">
            Buy now
          </a>
        )}
      </div>

      <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-[1fr_auto]"}`}>
        <a
          className="btn-whatsapp"
          href={whatsappLink(productEnquiryMessage(product))}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon size={18} /> Enquire on WhatsApp
        </a>
        {!compact && <WishlistButton slug={product.slug} name={product.name} withLabel />}
      </div>

      <p className="text-xs leading-relaxed text-ink-soft">
        {SHOP_ON
          ? "Place your order here. We then message you on WhatsApp with the final total and how to pay. Prepaid orders only (no COD)."
          : "Orders are confirmed personally on WhatsApp — we’ll share availability, the final price and payment details. Prepaid orders only (no COD)."}
      </p>
    </div>
  );
}
