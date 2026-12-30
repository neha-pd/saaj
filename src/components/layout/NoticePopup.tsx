"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { SmartLink } from "@/components/ui/SmartLink";
import { useStore } from "@/components/store/StoreProvider";
import { dateRange, useSiteContent } from "@/lib/site-content";

const SEEN = "saaj.popups.v1";
const seen = (): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(SEEN) ?? "[]") as string[];
  } catch {
    return [];
  }
};

/** Shows the team's popup once per visitor, a moment after the page opens. Never while someone is buying. */
export function NoticePopup() {
  const notice = useSiteContent().notices.find((n) => n.inPopup);
  const quiet = /^\/(checkout|cart|order)\b/.test(usePathname());
  const { cartOpen, searchOpen } = useStore();
  const busy = quiet || cartOpen || searchOpen;
  const [open, setOpen] = useState<string | null>(null);
  const id = notice?.id;

  useEffect(() => {
    if (!id || busy || seen().includes(id)) return;
    let t: ReturnType<typeof setTimeout>;
    const show = () => {
      // Someone looking at filters, a photo or a reel isn't interrupted. It comes when they are done.
      if (document.querySelector('[role="dialog"]')) return void (t = setTimeout(show, 1500));
      setOpen(id);
      // Remembered as soon as it shows, so it never comes back on the next page.
      try {
        window.localStorage.setItem(SEEN, JSON.stringify([...seen(), id].slice(-20)));
      } catch {}
    };
    t = setTimeout(show, 2500);
    return () => clearTimeout(t);
  }, [id, busy]);

  const close = useCallback(() => setOpen(null), []);
  if (!notice) return null;
  return (
    <Overlay open={open === notice.id && !quiet} onClose={close} label={notice.title} className="!rounded-2xl max-sm:mx-3 max-[899px]:mb-[calc(4.75rem+env(safe-area-inset-bottom))] max-[899px]:max-h-[calc(100dvh-7rem)] sm:!max-w-md">
      {notice.photo && (
        <div className={`relative bg-ivory-200 ${notice.isPoster ? "mx-auto aspect-[4/5] max-h-[62dvh]" : "aspect-[5/4]"}`}>
          <Image src={notice.photo} alt="" fill sizes="(min-width: 640px) 28rem, 100vw" className="object-cover" />
        </div>
      )}
      <div className={`p-6 text-center ${notice.isPoster ? "pt-0 md:pb-8" : "md:p-8"} ${notice.photo ? "" : "pt-14"}`}>
        <div className={notice.isPoster ? "sr-only" : undefined}>
          {dateRange(notice) && <p className="text-lg font-semibold text-rose-600">{dateRange(notice)}</p>}
          <h2 className="mt-1 text-[1.9rem] leading-tight">{notice.title}</h2>
          {(notice.place || notice.timing) && <p className="mt-2 text-lg leading-relaxed text-ink">{[notice.place, notice.timing].filter(Boolean).join(", ")}</p>}
          {notice.message && <p className="mt-2 leading-relaxed whitespace-pre-line text-ink-soft">{notice.message}</p>}
        </div>
        <div className="mt-6 grid gap-2.5">
          {notice.buttonLabel && notice.buttonLink && (
            <SmartLink href={notice.buttonLink} onClick={close} className="btn-primary">
              {notice.buttonLabel}
            </SmartLink>
          )}
          <button type="button" onClick={close} className={notice.buttonLabel ? "min-h-11 font-semibold text-ink-soft hover:text-navy-800" : "btn-primary"}>
            {notice.buttonLabel ? "Not now" : "Close"}
          </button>
        </div>
      </div>
    </Overlay>
  );
}
