"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { orderMessage, productEnquiryMessage, whatsappLink } from "@/lib/format";
import type { Product } from "@/lib/products";
import { SHOP_ON } from "@/lib/shop-api";
import { Price, isSoldOut } from "./ProductBits";
import { WishlistButton } from "./WishlistButton";

/** The buying buttons. On phones a bar with the price stays at the thumb once these have scrolled away (`bar`). */
export function ProductPurchase({ product, bar = false }: { product: Product; bar?: boolean }) {
  const { addToCart, cartLines, setCartOpen } = useStore();
  const router = useRouter();
  const main = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const inBag = cartLines.filter((l) => l.item.slug === product.slug).reduce((n, l) => n + l.item.qty, 0);

  useEffect(() => {
    if (!bar || !main.current) return;
    const watch = new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    watch.observe(main.current);
    return () => watch.disconnect();
  }, [bar]);

  const ask = (label: string) => (
    <a className="btn-outline w-full !px-3" href={whatsappLink(productEnquiryMessage(product))} target="_blank" rel="noopener noreferrer">
      <WhatsAppIcon size={20} /> {label}
    </a>
  );

  if (isSoldOut(product)) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-rose-50 p-4 leading-relaxed">This saree has sold out. Ask us and we&rsquo;ll tell you if it is coming back.</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {ask("Ask about it")}
          <WishlistButton slug={product.slug} name={product.name} withLabel />
        </div>
      </div>
    );
  }

  // Already in the bag: the button opens the bag, where the quantity can be changed.
  const add = (
    <button type="button" className="btn-primary" onClick={(e) => (inBag ? setCartOpen(true) : addToCart(product.slug, undefined, 1, { from: e.currentTarget }))}>
      {inBag ? "See your bag" : "Add to bag"}
    </button>
  );

  return (
    <div>
      <div ref={main} className="sj-acts">
        {add}
        <WishlistButton slug={product.slug} name={product.name} />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {SHOP_ON ? (
          <button
            type="button"
            className="btn-outline w-full"
            onClick={() => {
              if (!inBag) addToCart(product.slug, undefined, 1, { quiet: true });
              router.push("/checkout");
            }}
          >
            Buy now
          </button>
        ) : (
          <a className="btn-outline w-full" href={whatsappLink(orderMessage([{ product, qty: 1 }]))} target="_blank" rel="noopener noreferrer">
            Buy now
          </a>
        )}
        {ask("Ask on WhatsApp")}
      </div>
      <p className="mt-3 text-ink-soft">{SHOP_ON ? "You don’t pay here. We message you on WhatsApp with the total and how to pay." : "We confirm availability, the final price and how to pay on WhatsApp."}</p>
      {bar && (
        <div className={`sj-sticky ${away ? "sj-on" : ""}`} inert={!away}>
          <div>
            <b>
              <Price product={product} />
            </b>
            <span>{product.name}</span>
          </div>
          {add}
        </div>
      )}
    </div>
  );
}
