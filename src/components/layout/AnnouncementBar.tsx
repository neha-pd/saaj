"use client";

import { useEffect, useState } from "react";
import { SmartLink } from "@/components/ui/SmartLink";
import { announcements } from "@/lib/site";
import { dateRange, useSiteContent } from "@/lib/site-content";

/** Thin bar at the very top. Shows the team's notices first, then the standing lines from site.ts. */
export function AnnouncementBar() {
  const items = [
    ...useSiteContent().notices.filter((n) => n.inBar).map((n) => ({ text: [n.title, dateRange(n), n.place].filter(Boolean).join(", "), href: n.buttonLink || undefined, notice: true })),
    ...announcements.map((a) => ({ ...a, notice: false })),
  ];
  const [index, setIndex] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Shows each line once, then rests on the first: text that never stops moving is hard to read past.
    const t = window.setInterval(() => setIndex((i) => (i < count ? i + 1 : i)), 4500);
    return () => window.clearInterval(t);
  }, [count]);

  const current = items[index % count];
  return (
    <div className="bg-navy-800 text-white">
      <div className="container-saaj flex min-h-9 items-center justify-center py-1.5 text-center text-sm">
        <p key={current.text} className="line-clamp-1 flex animate-fade-in items-center gap-2">
          {current.notice && <span className="rounded-full bg-gold-400 px-2 py-0.5 text-[0.8rem] leading-tight font-medium text-navy-950">New</span>}
          {current.href ? (
            <SmartLink href={current.href} className="underline-offset-4 hover:underline">
              {current.text}
            </SmartLink>
          ) : (
            current.text
          )}
        </p>
      </div>
    </div>
  );
}
