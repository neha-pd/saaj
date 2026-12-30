"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { Motif } from "@/components/ui/Motif";
import { priceBands } from "@/lib/home-content";
import { useCatalogue } from "@/lib/live-catalogue";
import { sarees, useShownHome } from "./shown";

/** Three boxes by price. The amounts are set in the dashboard. Each box shows a saree of its own and counts them. */
export function Prices() {
  const { products, status } = useCatalogue();
  const boxes = priceBands(useShownHome())
    .map((b) => {
      const all = products.filter((p) => p.price != null && b.test(p.price));
      return { ...b, count: all.length, saree: [...all].sort((x, y) => Number(x.left === 0) - Number(y.left === 0) || y.price! - x.price!)[0] };
    })
    // Built prices can be old, so an empty box is only dropped once the live ones are here.
    .filter((b) => status !== "live" || b.count > 0);
  if (!boxes.length) return null;
  return (
    <section aria-labelledby="budget-heading" className="sj-budget">
      <div className="sj-top sj-mid">
        <Motif />
        <h2 id="budget-heading" className="h-section">
          Shop by budget
        </h2>
      </div>
      <div className="sj-tickets" style={{ "--boxes": boxes.length } as React.CSSProperties}>
        {boxes.map((b) => (
          <Link key={b.id} href={`/shop?price=${b.id}`} className="sj-ticket">
            <span className="sj-cloth">{b.saree?.images[0] && <Image src={b.saree.images[0].src} alt="" fill sizes="(max-width: 899px) 34vw, 14vw" />}</span>
            <span className="sj-amount">
              <b>{b.label}</b>
              <span>
                {status === "live" ? sarees(b.count) : "See them"} <ArrowRightIcon size={20} strokeWidth={1.8} />
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
