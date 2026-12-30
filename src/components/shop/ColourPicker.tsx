"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { asset } from "@/lib/asset";
import { colourPath, type Family } from "@/lib/colours";

/** A twist of cloth for every colour a saree can have, so a new colour always has its picture. */
export const CLOTH: Record<Family, string> = {
  Red: "/site/c-red.webp", Maroon: "/site/c-maroon.webp", Pink: "/site/c-rani-pink.webp", Orange: "/site/c-orange.webp", Yellow: "/site/c-yellow.webp", Green: "/site/c-green.webp",
  Blue: "/site/c-peacock-blue.webp", Navy: "/site/c-navy.webp", Purple: "/site/c-purple.webp", Lilac: "/site/c-lilac.webp", Brown: "/site/c-brown.webp", Cream: "/site/c-cream.webp",
  White: "/site/c-white.webp", Grey: "/site/c-grey.webp", Black: "/site/c-black.webp", Gold: "/site/c-gold.webp", Silver: "/site/c-silver.webp",
};
/** The cloth inside a round swatch (class sj-dot), in its smallest size. */
export const clothStyle = (name: Family) => ({ "--t": `url(${asset(CLOTH[name].replace(".webp", "-480.webp"))})` }) as CSSProperties;

/**
 * Round cloth swatches in one row that slides sideways, so it takes the same space with four colours or
 * seventeen. Each one is a real link to the colour's page. With `onPick`, a tap chooses the colour in place instead.
 */
export function ColourPicker({ colours, chosen, onPick }: { colours: readonly { name: Family }[]; chosen: Family | null; onPick?: (colour: Family | null) => void }) {
  return (
    <nav aria-label="Colours">
      <ul className="sj-dots">
        {colours.map(({ name }) => {
          const on = chosen === name;
          return (
            <li key={name} className="shrink-0">
              <Link
                href={`/sarees/${colourPath(name)}`}
                aria-current={on ? "true" : undefined}
                className="sj-dot"
                style={clothStyle(name)}
                onClick={(e) => {
                  if (!onPick || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onPick(on ? null : name);
                  e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
                }}
              >
                <i aria-hidden />
                {name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
