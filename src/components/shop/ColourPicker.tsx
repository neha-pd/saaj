"use client";

import Image from "next/image";
import Link from "next/link";
import { colourPath, type Family } from "@/lib/colours";

/** A twist of cloth for every colour a saree can have, so a new colour always has its picture. */
export const CLOTH: Record<Family, string> = {
  Red: "/site/c-red.webp", Maroon: "/site/c-maroon.webp", Pink: "/site/c-rani-pink.webp", Orange: "/site/c-orange.webp", Yellow: "/site/c-yellow.webp", Green: "/site/c-green.webp",
  Blue: "/site/c-peacock-blue.webp", Navy: "/site/c-navy.webp", Purple: "/site/c-purple.webp", Lilac: "/site/c-lilac.webp", Brown: "/site/c-brown.webp", Cream: "/site/c-cream.webp",
  White: "/site/c-white.webp", Grey: "/site/c-grey.webp", Black: "/site/c-black.webp", Gold: "/site/c-gold.webp", Silver: "/site/c-silver.webp",
};

/**
 * Round cloth swatches in one row: it slides sideways on a phone and wraps on a computer, so it takes the same
 * space with four colours or seventeen. Each one is a real link to the colour's page. With `onPick`, a tap
 * chooses the colour in place instead.
 */
export function ColourPicker({ colours, chosen, onPick }: { colours: readonly { name: Family }[]; chosen: Family | null; onPick?: (colour: Family | null) => void }) {
  const swatch = (name: Family | null, src: string, href: string) => {
    const on = chosen === name;
    return (
      <li key={name ?? "all"} className="shrink-0 snap-start">
        <Link
          href={href}
          aria-current={on ? "true" : undefined}
          onClick={(e) => {
            if (!onPick || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            onPick(name);
            e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
          }}
          className="group flex w-[4.75rem] flex-col items-center gap-2 md:w-24"
        >
          <span className={`rounded-full p-[3px] ring-2 transition-shadow duration-200 ${on ? "ring-rose-600" : "ring-transparent group-hover:ring-navy-800/25"}`}>
            <span className="relative block size-16 overflow-hidden rounded-full bg-ivory-200 ring-1 ring-navy-800/10 md:size-20">
              {/* The twist turns a little, as if the cloth were being wound. */}
              <Image src={src} alt="" fill sizes="80px" className={`object-cover object-[50%_44%] transition-transform duration-700 ease-[var(--ease-silk)] motion-reduce:transition-none ${on ? "rotate-90" : "group-hover:rotate-45"}`} />
            </span>
          </span>
          <span className={`text-[0.95rem] leading-tight ${on ? "font-medium text-rose-600" : "text-navy-800"}`}>{name ?? "All"}</span>
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Colours">
      <ul className="rail !gap-1.5 pt-1 pb-1 md:!gap-3 lg:flex-wrap">
        {swatch(null, "/site/s-folded.webp", "/shop")}
        {colours.map(({ name }) => swatch(name, CLOTH[name], `/sarees/${colourPath(name)}`))}
      </ul>
    </nav>
  );
}
