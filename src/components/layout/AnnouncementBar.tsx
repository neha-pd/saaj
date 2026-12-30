"use client";

import { useEffect, useState } from "react";
import { SmartLink } from "@/components/ui/SmartLink";
import { whatsappLink } from "@/lib/format";
import { announcements, site } from "@/lib/site";
import { dateRange, useSiteContent } from "@/lib/site-content";

/** Thin line at the very top. Shows the team's notices first, then the standing line from site.ts. */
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
    <div className="sj-bar1">
      <p key={current.text} className="flex min-w-0 animate-fade-in items-center gap-2">
        {current.notice && <span className="shrink-0 rounded bg-sun px-1.5 pt-0.5 text-[0.8rem] leading-tight font-bold text-navy-950">New</span>}
        {current.href ? (
          <SmartLink href={current.href} className="!block truncate underline-offset-4 hover:underline">
            {current.text}
          </SmartLink>
        ) : (
          <span className="truncate">{current.text}</span>
        )}
      </p>
      <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="-my-3 shrink-0 py-3 max-[899px]:hidden">
        WhatsApp {site.phoneDisplay}
      </a>
    </div>
  );
}
