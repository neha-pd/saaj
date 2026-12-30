"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { isSoldOut } from "@/components/product/ProductBits";
import { CLOTH, ColourPicker } from "@/components/shop/ColourPicker";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { colourPath, familiesOf, familyOf, type Family } from "@/lib/colours";
import { whatsappLink } from "@/lib/format";
import { useCatalogue } from "@/lib/live-catalogue";

/** The cloth panel fills the empty columns. Its height comes from a hidden frame as wide as one saree, so both end on the same line. */
const SPAN = ["", "lg:col-span-1", "lg:col-span-2", "lg:col-span-3"];
const ONE_COLUMN = ["", "", "lg:w-[calc((100%-1.25rem)/2)]", "lg:w-[calc((100%-2.5rem)/3)]"];

/**
 * Pick a colour, see its sarees right here. It keeps its height however many colours and sarees there are:
 * one row of swatches, then four sarees (eight on a computer when there are enough) and a way to the rest.
 */
export function ShopByColour() {
  const { products } = useCatalogue();
  const [picked, setPicked] = useState<Family | null>(null);
  const colours = familiesOf(products, "main");
  // The last saree of a colour can sell out or be hidden while the page is open.
  const colour = picked && colours.some((c) => c.name === picked) ? picked : null;

  const all = products
    .filter((p) => !colour || (p.colours[0] && familyOf(p.colours[0]) === colour))
    .sort((a, b) => Number(isSoldOut(a)) - Number(isSoldOut(b)) || a.rank - b.rank);
  const shown = all.slice(0, all.length >= 8 ? 8 : 4);
  const gap = 4 - shown.length;
  const word = colour?.toLowerCase();

  return (
    <section className="py-14 md:py-24" aria-labelledby="colour-heading">
      <div className="container-saaj">
        <SectionHeading id="colour-heading" accent="colour" link={{ href: "/shop", label: "See all" }}>
          Shop by
        </SectionHeading>
        <div className="mt-5 md:mt-8">
          <ColourPicker colours={colours} chosen={colour} onPick={setPicked} />
        </div>
        <ul key={colour ?? "all"} aria-live="polite" className="mt-6 grid animate-fade-in [animation-duration:300ms] grid-cols-2 gap-x-3 gap-y-8 md:mt-9 md:gap-x-5 md:gap-y-12 lg:grid-cols-4">
          {shown.map((p, i) => (
            <li key={p.slug} className={i > 3 ? "max-lg:hidden" : undefined}>
              <ProductCard product={p} />
            </li>
          ))}
          {colour && gap > 0 && (
            // Fills the row when a colour has only a few sarees, and turns the gap into a question to SAAJ.
            <li className={`${shown.length % 2 ? "" : "max-lg:hidden"} ${SPAN[gap]}`}>
              <div className="relative overflow-hidden rounded-2xl bg-ivory-200">
                <div aria-hidden className={`aspect-[2/3] ${ONE_COLUMN[gap]}`} />
                <Image src={CLOTH[colour]} alt="" fill sizes="(min-width: 1024px) 70vw, 46vw" className="object-cover object-[50%_44%]" />
                <a href={whatsappLink(`Hello SAAJ! I'm looking for a ${word} saree. Do you have more shades?`)} target="_blank" rel="noopener noreferrer" className="absolute inset-x-2.5 bottom-2.5 rounded-xl bg-white p-3 text-navy-800 transition-colors hover:bg-rose-50 lg:right-auto lg:bottom-5 lg:left-5 lg:w-72 lg:p-4">
                  <span className="block leading-snug font-medium">Another shade of {word}?</span>
                  <span className="mt-1 block text-[0.95rem] text-rose-600 underline underline-offset-4">Ask on WhatsApp</span>
                </a>
              </div>
            </li>
          )}
        </ul>
        {all.length > 4 && (
          <Link href={colour ? `/sarees/${colourPath(colour)}` : "/shop"} className={`btn-outline mt-8 w-full sm:w-auto ${all.length === 8 ? "lg:hidden" : ""}`}>
            See all {all.length} {word ? `${word} ` : ""}sarees
          </Link>
        )}
      </div>
    </section>
  );
}
