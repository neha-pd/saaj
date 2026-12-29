"use client";

import Image from "next/image";
import { useCallback, useRef, useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import type { ProductImage } from "@/lib/products";

/** Phones: photos swipe edge to edge. Computers: a large photo with small ones beside it. A tap opens it full screen. */
export function ProductGallery({ images, name }: { images: ProductImage[]; name: string }) {
  const [active, setActive] = useState(0);
  const [large, setLarge] = useState(false);
  const row = useRef<HTMLUListElement>(null);
  const close = useCallback(() => setLarge(false), []);
  const shown = images[Math.min(active, images.length - 1)];

  const show = (i: number) => {
    setActive(i);
    row.current?.children[i]?.scrollIntoView({ inline: "start", block: "nearest" });
  };

  return (
    <div className="lg:grid lg:grid-cols-[5.5rem_1fr] lg:gap-4">
      <div className="relative -mx-5 sm:-mx-8 lg:order-last lg:mx-0">
        <ul
          ref={row}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] lg:overflow-hidden lg:rounded-2xl [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        >
          {/* Keyed by place, not by photo: when the team's order arrives, the browser would otherwise follow the old main photo. */}
          {images.map((img, i) => (
            <li key={i} className="w-full shrink-0 snap-start">
              <button type="button" onClick={() => setLarge(true)} aria-label={`Open photo ${i + 1} of ${images.length} full screen`} className="relative block aspect-[4/5] max-h-[52svh] w-full cursor-zoom-in bg-ivory-200 lg:aspect-[3/4] lg:max-h-none">
                <Image src={img.src} alt={img.alt || name} fill priority={i === 0} sizes="(min-width: 1024px) 46vw, 100vw" className="object-cover object-top" />
              </button>
            </li>
          ))}
        </ul>
        {images.length > 1 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center gap-1.5 lg:hidden">
            {images.map((img, i) => (
              <span key={img.src} className={`h-1.5 rounded-full transition-all duration-300 ${i === active ? "w-6 bg-white" : "w-1.5 bg-white/65"}`} />
            ))}
          </div>
        )}
      </div>

      <ul className="hidden content-start gap-3 lg:grid" aria-label="Photos">
        {images.length > 1 &&
          images.map((img, i) => (
            <li key={img.src}>
              <button
                type="button"
                onClick={() => show(i)}
                aria-label={`Show photo ${i + 1} of ${images.length}`}
                aria-current={i === active}
                className={`relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-ivory-200 outline-2 outline-offset-2 ${i === active ? "outline-navy-800" : "outline-transparent hover:outline-sand-300"}`}
              >
                <Image src={img.src} alt="" fill sizes="88px" className="object-cover object-top" />
              </button>
            </li>
          ))}
      </ul>

      <Overlay open={large} onClose={close} label="Photo" className="!max-w-3xl !rounded-none !bg-navy-950 sm:!rounded-3xl">
        <div className="relative h-[92dvh] w-full">
          <Image src={shown.src} alt={shown.alt || name} fill sizes="100vw" className="object-contain" />
        </div>
      </Overlay>
    </div>
  );
}
