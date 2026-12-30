"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { ArrowRightIcon, PlayIcon } from "@/components/ui/Icons";
import { Overlay } from "@/components/ui/Overlay";
import { useReels } from "@/components/reels/ReelViewer";
import { ReelMedia } from "@/components/reels/ReelMedia";
import { whatsappLink } from "@/lib/format";
import type { ProductImage } from "@/lib/products";
import { reelPermalink, type Reel } from "@/lib/reels";

const HALF = "(min-width: 900px) 30vw, 80vw";

/**
 * Computers: big photos two by two, and a closer look under the pointer. Phones: they swipe.
 * A tap opens a photo full screen. The last tile is the saree's reel, or a way to ask for a video.
 */
export function ProductGallery({ images, name, reel }: { images: ProductImage[]; name: string; reel?: Reel }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const shown = open == null ? undefined : images[open];
  const step = (by: number) => setOpen((i) => (i == null ? i : (i + by + images.length) % images.length));

  /** The part of the cloth under the pointer grows. */
  const closer = (e: React.PointerEvent<HTMLElement>) => {
    const img = e.currentTarget.querySelector("img");
    if (!img || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    img.style.transform = e.type === "pointerleave" ? "" : "scale(2.2)";
  };

  return (
    <div className="sj-gal" data-fly>
      {/* Keyed by place, not by photo: when the team's order arrives, the browser would otherwise follow the old main photo. */}
      {images.map((img, i) => (
        <button key={i} type="button" onClick={() => setOpen(i)} onPointerMove={closer} onPointerLeave={closer} aria-label={`Open photo ${i + 1} of ${images.length} full screen`} className={`sj-zoom ${img.own ? "sj-real" : ""}`}>
          <Image src={img.src} alt={img.alt || name} fill priority={i === 0} fetchPriority={i === 0 ? "high" : undefined} sizes={HALF} />
          {img.own && <span className="sj-own">Our own photo</span>}
        </button>
      ))}
      {reel ? <ReelTile reel={reel} name={name} /> : <AskForVideo name={name} />}

      <Overlay open={open != null} onClose={close} label="Photo" className="!max-w-4xl !rounded-none !bg-navy-950 sm:!rounded-xl">
        {shown && (
          <div className="relative h-[92dvh] w-full">
            <Image src={shown.src} alt={shown.alt || name} fill sizes="100vw" className="object-contain" />
            {images.length > 1 && (
              <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
                {[-1, 1].map((by) => (
                  <button key={by} type="button" onClick={() => step(by)} aria-label={by < 0 ? "Photo before" : "Next photo"} className="grid size-12 place-items-center rounded-full bg-white text-navy-800 transition-colors hover:bg-rose-600 hover:text-white">
                    <ArrowRightIcon size={22} className={by < 0 ? "rotate-180" : ""} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Overlay>
    </div>
  );
}

/** Shows the cover, so nothing heavy loads by itself. Plays under the pointer; a tap opens it with sound. */
function ReelTile({ reel, name }: { reel: Reel; name: string }) {
  const { open } = useReels();
  const [over, setOver] = useState(false);
  const inside = (
    <>
      {over && reel.video ? <ReelMedia reel={reel} playing /> : <Image src={reel.poster} alt="" fill sizes={HALF} unoptimized className="object-cover" />}
      <span className="sj-pl">
        <PlayIcon size={24} />
      </span>
    </>
  );
  if (!reel.video) {
    return (
      <a href={reelPermalink(reel.code)} target="_blank" rel="noopener noreferrer" className="sj-real" aria-label={`Watch the reel of ${name} on Instagram`}>
        {inside}
        <span className="sj-own">Watch on Instagram</span>
      </a>
    );
  }
  return (
    <button type="button" className="sj-real" onClick={() => open([reel], 0)} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(true)} onPointerLeave={() => setOver(false)} aria-label={`Play the reel of ${name}`}>
      {inside}
    </button>
  );
}

const AskForVideo = ({ name }: { name: string }) => (
  <a href={whatsappLink(`Hello SAAJ! Can you send me a video of the ${name}?`)} target="_blank" rel="noopener noreferrer" className="sj-real sj-askvideo">
    <span className="font-display text-[clamp(1.6rem,2.6vw,2.6rem)] leading-[1.04] font-bold tracking-tight">Want to see it move?</span>
    <span className="btn-primary self-start">Ask for a video</span>
  </a>
);
