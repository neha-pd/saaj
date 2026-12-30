"use client";

import Image from "next/image";
import Link from "next/link";
import { formatPrice, orderMessage, whatsappLink } from "@/lib/format";
import { useCatalogue } from "@/lib/live-catalogue";
import { SHOP_ON } from "@/lib/shop-api";
import { useStore } from "@/components/store/StoreProvider";
import { ProductCard } from "@/components/product/ProductCard";
import { ProductLink, isSoldOut } from "@/components/product/ProductBits";
import { MinusIcon, PlusIcon, WhatsAppIcon } from "@/components/ui/Icons";

/**
 * Bag lines and total. With the backend on, "Place order" opens the checkout.
 * Without it, the order is handed to WhatsApp as before.
 */
export function CartContents({ onNavigate, page = false }: { onNavigate?: () => void; page?: boolean }) {
  const { cartLines, updateQty, removeFromCart, ready } = useStore();
  const { products } = useCatalogue();

  if (cartLines.length === 0) {
    const newest = products.filter((p) => !isSoldOut(p)).sort((a, b) => a.listedOrder - b.listedOrder).slice(0, page ? 4 : 2);
    return (
      <div className="flex flex-1 flex-col" onClick={(e) => (e.target as Element).closest("a") && onNavigate?.()}>
        <p className="text-lg text-ink-soft">{!ready ? "Opening your bag…" : newest.length ? "Nothing in it yet. These just came in:" : "Nothing in it yet."}</p>
        {ready && newest.length > 0 && (
          <div className={page ? "sj-grid mt-6" : "sj-grid mt-5 [--n:2]"}>
            {newest.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        )}
        <div className={page ? "mt-10" : "mt-auto pt-8"}>
          <Link href="/shop" className={`btn-primary ${page ? "" : "w-full"}`}>
            See all sarees
          </Link>
        </div>
      </div>
    );
  }

  const priced = cartLines.every((l) => l.product.price != null);
  const subtotal = cartLines.reduce((sum, l) => sum + (l.product.price ?? 0) * l.item.qty, 0);
  const message = orderMessage(cartLines.map((l) => ({ product: l.product, colour: l.item.colour, qty: l.item.qty })));

  return (
    <div className={page ? "grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:gap-16" : "flex flex-1 flex-col"}>
      <ul className={page ? "" : "flex-1"}>
        {cartLines.map(({ item, product }) => (
          <li key={`${item.slug}-${item.colour ?? ""}`} className="sj-bagli">
            <ProductLink slug={product.slug} onClick={onNavigate} tabIndex={-1} aria-hidden>
              <Image src={product.images[0].src} alt="" width={156} height={224} sizes="78px" />
            </ProductLink>
            <div className="min-w-0">
              <ProductLink slug={product.slug} onClick={onNavigate} className="block text-lg leading-tight text-navy-800 hover:text-rose-600">
                {product.name}
              </ProductLink>
              {item.colour && <p className="font-medium text-ink-soft">{item.colour}</p>}
              <p className="mt-1 text-lg font-bold">{formatPrice(product.price)}</p>
              {product.left != null && item.qty > product.left && (
                <p className="mt-1 text-rose-600" role="status">
                  {product.left === 0 ? "Sold out. Please remove it to order the rest." : `Only ${product.left} left. Please lower the quantity.`}
                </p>
              )}
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="sj-stepper" role="group" aria-label={`How many of ${product.name}`}>
                  <button type="button" onClick={() => updateQty(item.slug, item.colour, item.qty - 1)} aria-label={`One less ${product.name}`}>
                    <MinusIcon size={17} />
                  </button>
                  <output aria-live="polite">{item.qty}</output>
                  <button type="button" onClick={() => updateQty(item.slug, item.colour, item.qty + 1)} disabled={item.qty >= Math.min(10, product.left ?? 10)} aria-label={`One more ${product.name}`}>
                    <PlusIcon size={17} />
                  </button>
                </div>
                <button type="button" onClick={() => removeFromCart(item.slug, item.colour)} className="link min-h-11 !text-ink-soft">
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className={page ? "self-start rounded-lg bg-ivory-100 p-5 md:p-7 lg:sticky lg:top-36" : "sticky bottom-0 -mx-6 mt-4 border-t border-sand-300 bg-white px-6 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"}>
        <p className="sj-total !pt-1">
          <span>Total</span>
          <span>{priced ? formatPrice(subtotal) : "We’ll confirm it"}</span>
        </p>
        {SHOP_ON ? (
          <Link href="/checkout" onClick={onNavigate} className="btn-primary my-3 min-h-14 w-full">
            Place order
          </Link>
        ) : (
          <a className="btn-whatsapp my-3 w-full" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={18} /> Place order on WhatsApp
          </a>
        )}
        <p className="text-ink-soft">You don&rsquo;t pay now. We message you on WhatsApp with the final total, delivery included. All sales are final.</p>
      </div>
    </div>
  );
}
