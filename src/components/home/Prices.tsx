"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { priceBands, type PriceBand } from "@/lib/home-content";
import { useCatalogue } from "@/lib/live-catalogue";
import { sarees, useShownHome } from "./shown";

/** --h and --d: height and drop of the picture in the box. --mh: its height on a phone. */
const LOOK: Record<PriceBand["id"], { src: string; width: number; height: number; alt: string; style: Record<string, string> }> = {
  under: { src: "/site/d-boss.webp", width: 1200, height: 2373, alt: "A white-haired woman in a navy saree and sunglasses, with an umbrella on her shoulder", style: { "--b": "var(--mint)", "--h": "87%", "--d": "-6%", "--mh": "118%" } },
  between: { src: "/site/d-scooter.webp", width: 1200, height: 1173, alt: "A woman in a rani pink saree sitting on a cream scooter", style: { "--b": "var(--sun)", "--h": "62%", "--d": "5%", "--mh": "78%" } },
  above: { src: "/site/d-jump.webp", width: 1200, height: 1813, alt: "A woman jumping for joy in a peacock blue saree", style: { "--b": "var(--coral)", "--h": "76%", "--d": "3%", "--mh": "96%" } },
};

/** Three boxes by price. The amounts are set in the dashboard, and each box counts its own sarees. */
export function Prices() {
  const { products, status } = useCatalogue();
  const boxes = priceBands(useShownHome())
    .map((b) => ({ ...b, count: products.filter((p) => p.price != null && b.test(p.price)).length }))
    // Built prices can be old, so an empty box is only dropped once the live ones are here.
    .filter((b) => status !== "live" || b.count > 0);
  if (!boxes.length) return null;
  return (
    <section aria-label="Shop by price" className="sj-doors" style={{ "--boxes": boxes.length } as React.CSSProperties}>
      {boxes.map((b) => {
        const { style, ...picture } = LOOK[b.id];
        return (
          <Link key={b.id} href={`/shop?price=${b.id}`} className="sj-door" style={style as React.CSSProperties}>
            <h2>{b.label}</h2>
            <Image {...picture} alt={picture.alt} sizes="(max-width: 899px) 60vw, 40vw" />
            <span className="sj-link flex min-h-11 items-center gap-2 font-bold">
              {status === "live" ? sarees(b.count) : "See them"} <ArrowRightIcon size={22} strokeWidth={2} />
            </span>
          </Link>
        );
      })}
    </section>
  );
}
