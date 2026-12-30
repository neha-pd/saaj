"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { useCatalogue } from "@/lib/live-catalogue";
import { fabricLink, fabricsOf, useShownHome } from "./shown";

/** Six fit in one row on a computer. A phone slides through more. */
const ROW = 6;

/** Fabrics come from the sarees by themselves, the biggest first. */
export function Fabrics() {
  const { products } = useCatalogue();
  const fabrics = fabricsOf(products, useShownHome()).slice(0, 14);
  if (!fabrics.length) return null;
  return (
    <nav aria-label="Shop by fabric" className="sj-arches" style={{ "--cols": Math.max(5, Math.min(ROW, fabrics.length) + 1) } as React.CSSProperties}>
      {fabrics.map((f, i) => (
        <Link key={f.name} href={fabricLink(f.name)} className={`sj-arch ${i >= ROW ? "min-[900px]:hidden" : ""}`}>
          <div className="relative">
            <Image src={f.saree.images[0].src} alt="" fill sizes="(max-width: 899px) 100px, 15vw" />
          </div>
          {f.name}
        </Link>
      ))}
      <Link href="/shop" className="sj-arch sj-all">
        <div>
          <ArrowRightIcon size={38} strokeWidth={1.8} />
        </div>
        All sarees
      </Link>
    </nav>
  );
}
