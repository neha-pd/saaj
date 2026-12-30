"use client";

import { useEffect, type ComponentType } from "react";
import { useReels } from "@/components/reels/ReelViewer";
import type { Section } from "@/lib/home-content";
import { useSiteContent } from "@/lib/site-content";
import { About } from "./About";
import { Customers } from "./Customers";
import { Fabrics } from "./Fabrics";
import { Fresh } from "./Fresh";
import { Hero } from "./Hero";
import { Prices } from "./Prices";
import { Reels } from "./Reels";
import { useShownHome } from "./shown";
import { Stalls } from "./Stalls";
import { TopPosters } from "./TopPosters";

const PARTS: Record<Section, ComponentType> = { hero: Hero, fabrics: Fabrics, fresh: Fresh, prices: Prices, reels: Reels, customers: Customers, stalls: Stalls, about: About };

/**
 * Links such as /#stalls land before the reels above that section have arrived, and these then push it down.
 * So it is brought back into view once they are here, unless the visitor is already on the way somewhere.
 */
function useLanding(arrived: unknown) {
  useEffect(() => {
    const target = document.getElementById(window.location.hash.slice(1));
    if (!target) return;
    const moved = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    let free = true;
    const leave = () => (free = false);
    moved.forEach((e) => window.addEventListener(e, leave, { passive: true, once: true }));
    const land = () => free && target.scrollIntoView({ behavior: "instant" });
    land();
    const t = setTimeout(land, 400);
    return () => {
      clearTimeout(t);
      moved.forEach((e) => window.removeEventListener(e, leave));
    };
  }, [arrived]);
}

/** The sections the team switched on, in their order (dashboard, Website). */
export function HomePage() {
  const { order, off } = useShownHome();
  const { posters } = useSiteContent();
  useLanding(useReels().reels);
  const shown = order.filter((s) => !off.includes(s));
  return (
    <div className="sj-home">
      <TopPosters posters={posters} />
      {!shown.includes("hero") && posters.length === 0 && <h1 className="sr-only">Handloom sarees by SAAJ</h1>}
      {shown.map((s) => {
        const Part = PARTS[s];
        // The server hides and sorts these by their name when the team rearranged the page (server/src/pages.ts).
        return (
          <div key={s} data-section={s}>
            <Part />
          </div>
        );
      })}
    </div>
  );
}
