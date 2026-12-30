"use client";

import Image from "next/image";
import { useRef } from "react";
import { Price, ProductLink, isSoldOut } from "@/components/product/ProductBits";
import { ReelClip } from "@/components/reels/ReelClip";
import { useReels } from "@/components/reels/ReelViewer";
import { useStore } from "@/components/store/StoreProvider";
import { ArrowRightIcon, PlayIcon, PlusIcon } from "@/components/ui/Icons";
import { Motif } from "@/components/ui/Motif";
import { useCatalogue } from "@/lib/live-catalogue";
import { useShownHome } from "./shown";

/** Reels tied to a saree in the dashboard. Each one carries that saree's price and an Add button. */
export function Reels() {
  const { reels, open } = useReels();
  const { products } = useCatalogue();
  const { addToCart } = useStore();
  const { reelsTitle } = useShownHome();
  const rail = useRef<HTMLDivElement>(null);

  const list = reels
    .flatMap((reel) => {
      const saree = products.find((p) => p.slug === reel.saree);
      return saree?.images[0] ? [{ reel, saree }] : [];
    })
    // Ones that move and can still be bought come first.
    .sort((a, b) => Number(isSoldOut(a.saree)) - Number(isSoldOut(b.saree)) || Number(!a.reel.video) - Number(!b.reel.video))
    .slice(0, 16);
  if (!list.length) return null;

  const move = (by: 1 | -1) => {
    const el = rail.current;
    el?.scrollBy({ left: by * el.clientWidth * 0.7, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <section className="sj-watch" aria-labelledby="reels-heading">
      <div className="sj-top sj-mid">
        <Motif />
        <h2 id="reels-heading" className="h-section !text-white">
          {reelsTitle}
        </h2>
        <div className="sj-arrows">
          <button type="button" onClick={() => move(-1)} aria-label="Back">
            <ArrowRightIcon size={24} strokeWidth={2} className="rotate-180" />
          </button>
          <button type="button" onClick={() => move(1)} aria-label="More reels">
            <ArrowRightIcon size={24} strokeWidth={2} />
          </button>
        </div>
      </div>
      <div ref={rail} className="sj-rail" tabIndex={0} role="group" aria-label="Reels of sarees">
        {list.map(({ reel, saree }, i) => (
          <article key={reel.code} className="sj-reel">
            <button type="button" className="sj-v" onClick={() => open(list.map((l) => l.reel), i)} aria-label={`Watch the ${saree.name}`}>
              <ReelClip reel={reel} behind={saree.images[0].src} sizes="(max-width: 899px) 66vw, 330px" />
              <span aria-hidden className="absolute right-3 bottom-3 grid size-11 place-items-center rounded-full bg-white/90 text-navy-800">
                <PlayIcon size={22} />
              </span>
            </button>
            <div className="sj-buy">
              <ProductLink slug={saree.slug} tabIndex={-1} aria-hidden>
                <Image src={saree.images[0].src} alt="" width={104} height={132} sizes="60px" />
              </ProductLink>
              <ProductLink slug={saree.slug} className="min-h-11 content-center">
                <b className="line-clamp-2">{saree.name}</b>
                <span>{isSoldOut(saree) ? "Sold out" : <Price product={saree} />}</span>
              </ProductLink>
              {!isSoldOut(saree) && (
                <button type="button" className="sj-plus" onClick={() => addToCart(saree.slug)} aria-label={`Add ${saree.name} to your bag`}>
                  <PlusIcon size={24} strokeWidth={2} />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
