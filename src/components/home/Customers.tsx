"use client";

import { useState } from "react";
import { ReelClip } from "@/components/reels/ReelClip";
import { useReels } from "@/components/reels/ReelViewer";
import { Motif } from "@/components/ui/Motif";
import type { Reel } from "@/lib/reels";
import { useShownHome } from "./shown";

const MOST = 12;
/** Fewer than this can't fill the screen twice, so they stand still in a row. */
const LOOP = 6;
const month = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** Customers' clips (reels the team placed under Reviews), passing by slowly. */
export function Customers() {
  const { reels, open } = useReels();
  const { customersTitle } = useShownHome();
  const [paused, setPaused] = useState(false);
  const list = reels.filter((r) => r.tags.includes("review")).sort((a, b) => Number(!a.video) - Number(!b.video)).slice(0, MOST);
  if (!list.length) return null;
  const loops = list.length >= LOOP;

  const clip = (reel: Reel, i: number, copy: boolean) => (
    <button key={`${reel.code}${copy ? "-2" : ""}`} type="button" onClick={() => open(list, i)} {...(copy ? { tabIndex: -1, "aria-hidden": true } : { "aria-label": `Watch: ${reel.title}` })}>
      <div className="relative">
        <ReelClip reel={reel} sizes="(max-width: 899px) 42vw, 250px" />
      </div>
      {reel.postedAt ? month.format(new Date(reel.postedAt)) : ""}
    </button>
  );

  return (
    <section className="sj-folk" aria-labelledby="customers-heading">
      <div className="sj-top sj-mid">
        <Motif />
        <h2 id="customers-heading" className="h-section">
          {customersTitle}
        </h2>
        {loops && (
          <button type="button" aria-pressed={paused} onClick={() => setPaused((p) => !p)} className="link min-h-11 text-lg motion-reduce:hidden">
            {paused ? "Play" : "Pause"}
          </button>
        )}
      </div>
      <div className={`sj-belt ${loops ? "" : "sj-row"} ${paused ? "sj-stop" : ""}`} style={{ animationDuration: `${list.length * 8}s` }}>
        {list.map((r, i) => clip(r, i, false))}
        {loops && list.map((r, i) => clip(r, i, true))}
      </div>
    </section>
  );
}
