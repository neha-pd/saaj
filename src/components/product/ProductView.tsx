"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CameraIcon, InstagramIcon, PlusIcon, ShareIcon } from "@/components/ui/Icons";
import { Motif } from "@/components/ui/Motif";
import { SeeItOnYou } from "@/components/tryon/SeeItOnYou";
import { colourPath, familyOf } from "@/lib/colours";
import { whatsappLink } from "@/lib/format";
import { useCatalogue } from "@/lib/live-catalogue";
import { getProduct, type Product } from "@/lib/products";
import type { Reel } from "@/lib/reels";
import { SHOP_ON, api } from "@/lib/shop-api";
import { count } from "@/lib/visits";
import { Availability, PriceLine, isSoldOut } from "./ProductBits";
import { ProductCard } from "./ProductCard";
import { ProductGallery } from "./ProductGallery";
import { ProductPurchase } from "./ProductPurchase";

/** The phone's own share sheet (WhatsApp, Messages…), or a WhatsApp message where there isn't one. */
async function share(name: string) {
  const url = window.location.href.split("?")[0];
  const text = `What do you think of this saree? ${name}`;
  if (navigator.share) await navigator.share({ title: name, text, url }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener,noreferrer");
}

/** Asked once and kept while the page is open. */
let reels: Promise<Reel[]> | undefined;
function useReelOf(slug: string) {
  const [found, setFound] = useState<{ slug: string; reel?: Reel }>();
  useEffect(() => {
    if (!SHOP_ON) return;
    reels ??= api<{ reels: Reel[] }>("reels").then((r) => r.reels, () => ((reels = undefined), []));
    let here = true;
    void reels.then((all) => here && setFound({ slug, reel: all.find((r) => r.saree === slug) }));
    return () => void (here = false);
  }, [slug]);
  return found?.slug === slug ? found.reel : undefined;
}

/** Closest first: the same colour, then the same fabric, then a shared collection. Sold out ones last. */
function alike(product: Product, all: Product[]) {
  const family = product.colours[0] && familyOf(product.colours[0]);
  const near = (p: Product) =>
    (isSoldOut(p) ? -10 : 0) + (family && p.colours[0] && familyOf(p.colours[0]) === family ? 3 : 0) + (product.fabric && p.fabric === product.fabric ? 2 : 0) + p.collections.filter((c) => product.collections.includes(c)).length;
  return all.filter((p) => p.slug !== product.slug).sort((a, b) => near(b) - near(a) || a.rank - b.rank).slice(0, 4);
}

/** Everything on a saree's page. Shows the built copy first, then the live details. */
export function ProductView({ slug }: { slug: string }) {
  const { products, status, offers } = useCatalogue();
  const product = getProduct(slug, products);
  const reel = useReelOf(slug);
  const onSite = Boolean(product) && status === "live";
  useEffect(() => {
    if (onSite) count("view", slug);
  }, [onSite, slug]);

  if (!product) {
    return (
      <div className="container-saaj min-h-[55vh] pt-14 pb-24 md:pt-24">
        {status === "loading" ? (
          <p className="text-ink-soft" role="status">
            Opening this saree…
          </p>
        ) : (
          <>
            <h1 className="max-w-xl text-[2.25rem] md:text-[3.5rem]">This saree isn&rsquo;t here any more</h1>
            <p className="mt-4 text-lg text-ink-soft">It may have found its home. There are others waiting for you.</p>
            <Link href="/shop" className="btn-primary mt-8">
              See all sarees
            </Link>
          </>
        )}
      </div>
    );
  }

  const family = product.colours[0] && familyOf(product.colours[0]);
  const parent = product.fabric ? { name: product.fabric, href: `/shop?fabric=${encodeURIComponent(product.fabric)}` } : family ? { name: family, href: `/sarees/${colourPath(family)}` } : null;
  const facts = [
    { label: "Fabric", value: [product.fabric, product.weave].filter(Boolean).join(", ") },
    { label: "Colour", value: product.colours.map((c) => c.name).join(", ") },
    { label: "Border", value: product.border },
    { label: "Pallu", value: product.pallu },
    { label: "Length", value: product.length },
    { label: "Blouse piece", value: product.blousePiece },
  ];
  // "length and blouse piece": one line to ask, instead of a row of blanks.
  const unknown = facts.filter((f) => !f.value && f.label !== "Colour").map((f) => f.label.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1");
  const more = alike(product, products);
  const small = "flex min-h-12 items-center justify-center gap-2 rounded-lg bg-ivory-100 px-3 py-2 text-center leading-tight font-semibold text-navy-800 transition-colors hover:bg-ivory-200";

  return (
    <>
      <nav aria-label="Where you are" className="sj-crumb">
        <Link href="/">Home</Link>
        <span aria-hidden>/</span>
        <Link href="/shop">Sarees</Link>
        {parent && (
          <>
            <span aria-hidden>/</span>
            <Link href={parent.href}>{parent.name}</Link>
          </>
        )}
        <span aria-hidden className="max-sm:hidden">/</span>
        <span className="max-sm:hidden">{product.name}</span>
      </nav>

      <div className="sj-item">
        <ProductGallery key={product.slug} images={product.images} name={product.name} reel={reel} />

        <div className="sj-info">
          <h1>{product.name}</h1>
          <p className="sj-cost">
            <PriceLine product={product} large />
          </p>
          <Availability product={product} />
          {product.description && <p className="sj-lead">{product.description}</p>}
          {product.price != null && !isSoldOut(product) && offers.length > 0 && (
            <ul className="mb-5 flex flex-wrap gap-2">
              {offers.map((o) => (
                <li key={o.code} className="flex items-center gap-2.5 rounded-lg border-[1.5px] border-dashed border-gold-500 py-1 pr-1.5 pl-3 font-semibold">
                  {o.title}
                  <span className="rounded-md bg-gold-300 px-2.5 pt-1.5 pb-1 leading-none font-bold text-navy-800 select-all">{o.code}</span>
                </li>
              ))}
            </ul>
          )}

          <ProductPurchase product={product} bar />
          {SHOP_ON && (
            <div className="mt-4">
              <SeeItOnYou product={product} />
            </div>
          )}

          <dl>
            {facts
              .filter((f) => f.value)
              .map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
          </dl>
          {unknown && (
            <p className="border-b border-sand-300 py-3">
              <a href={whatsappLink(`Hello SAAJ! Can you tell me the ${unknown} of the ${product.name}?`)} target="_blank" rel="noopener noreferrer" className="link">
                Ask about {unknown}
              </a>
            </p>
          )}
          <details>
            <summary>
              Care <PlusIcon />
            </summary>
            <p>{product.care ?? "We share care guidance for this saree with your order."}</p>
          </details>
          <details>
            <summary>
              Delivery and payment <PlusIcon />
            </summary>
            <p>We send to any address in India and tell you the day when we confirm your order. You pay before we send. There is no cash on delivery.</p>
          </details>
          <details>
            <summary>
              Returns <PlusIcon />
            </summary>
            <p>
              All sales are final, so please ask for more photos or a video before you order. Small irregularities in the weave are part of handloom, not a fault.{" "}
              <Link href="/shipping-returns" className="link">
                Shipping and returns
              </Link>
            </p>
          </details>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <a href={whatsappLink(`Hello SAAJ! Can you show me the ${product.name} on a video call?`)} target="_blank" rel="noopener noreferrer" className={small}>
              <CameraIcon size={22} className="shrink-0" /> See it on a video call
            </a>
            <button type="button" onClick={() => void share(product.name)} className={small}>
              <ShareIcon size={22} className="shrink-0" /> Ask your family
            </button>
          </div>
          {product.instagramUrl && (
            <a href={product.instagramUrl} target="_blank" rel="noopener noreferrer" className="link mt-5 inline-flex min-h-11 items-center gap-2">
              <InstagramIcon size={20} /> See it on Instagram
            </a>
          )}
        </div>
      </div>

      {more.length > 0 && (
        <section className="sj-sec pb-[clamp(70px,9vw,120px)]" aria-labelledby="more-heading">
          <div className="sj-top sj-mid">
            <Motif />
            <h2 id="more-heading" className="h-section">
              You may also like
            </h2>
          </div>
          <div className="sj-grid sj-four">
            {more.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
