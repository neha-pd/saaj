"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { ProductLink } from "@/components/product/ProductBits";
import { Motif } from "@/components/ui/Motif";
import { SmartLink } from "@/components/ui/SmartLink";
import { formatPrice } from "@/lib/format";
import { HOME } from "@/lib/home-content";
import { useCatalogue } from "@/lib/live-catalogue";
import { useAwake, useShownHome } from "./shown";

/** How much of the photo's spare width is to the left when a phone opens it. */
const START = 0.62;
/** Past this point a tag opens to the left, so its price is never cut off. */
const EDGE = 76;

/**
 * The big photo with price tags the team placed on it. The server writes the photo and the words into the page
 * (the data-hero marks, server/src/pages.ts), so nothing flashes. Tags appear once the live prices are here:
 * a saree that is sold out or hidden loses its tag by itself.
 */
export function Hero() {
  const home = useShownHome();
  // The server changes the photo and the words, not the photo's description or how the link opens. Those follow here.
  const awake = useAwake();
  const { products, status } = useCatalogue();
  const pan = useRef<HTMLDivElement>(null);

  // On phones the photo is wider than the screen: open it on the middle of the picture, and let the finger do the rest.
  useEffect(() => {
    const el = pan.current;
    if (el && el.scrollLeft === 0) el.scrollLeft = (el.scrollWidth - el.clientWidth) * START;
  }, []);

  const tags = status !== "live" ? [] : home.tags.flatMap((t) => {
    const saree = products.find((p) => p.slug === t.slug);
    return saree && saree.left !== 0 ? [{ ...t, saree }] : [];
  });

  return (
    <section className="sj-hero" aria-label="Featured sarees">
      <div ref={pan} className="sj-pan">
        <div className="sj-shot">
          <span aria-hidden className="sj-start" />
          <Image
            data-hero="photo"
            src={home.photo}
            alt={!awake || home.photo === HOME.photo ? "Handloom sarees in navy, lilac, peacock blue, mustard, green and rani pink on a line between two palms" : ""}
            width={1920}
            height={1280}
            sizes="(max-width: 899px) 80vh, 62vw"
            priority
            fetchPriority="high"
            draggable={false}
          />
          {tags.map(({ saree, x, y }) => {
            const flip = x > EDGE;
            return (
              <ProductLink key={saree.slug} slug={saree.slug} className={`sj-pin animate-fade-in ${flip ? "sj-flip" : ""}`} style={{ top: `${y}%`, ...(flip ? { right: `${100 - x}%` } : { left: `${x}%` }) }}>
                <i aria-hidden />
                <span>
                  <small>{saree.name.split(" ").slice(0, 2).join(" ")}</small>
                  {formatPrice(saree.price)}
                </span>
              </ProductLink>
            );
          })}
        </div>
      </div>
      <div className="sj-say">
        <Motif left />
        <h1 data-hero="title" className="min-[900px]:!text-white">{home.title}</h1>
        <p data-hero="text">{home.text}</p>
        <SmartLink key={awake ? "live" : "built"} data-hero="button" href={home.buttonLink} className="btn sj-btn bg-rose-600 text-white hover:bg-navy-800 min-[900px]:bg-sun min-[900px]:text-navy-950 min-[900px]:hover:bg-white">
          {home.button}
        </SmartLink>
      </div>
    </section>
  );
}
