"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { reelPermalink, type Reel, type ReelGroup } from "@/lib/reels";
import { SHOP_ON, api } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { whatsappLink } from "@/lib/format";
import { Price, ProductLink, isSoldOut } from "@/components/product/ProductBits";
import { useStore } from "@/components/store/StoreProvider";
import { ArrowRightIcon, CloseIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { Roundel } from "@/components/ui/Logo";
import { useCatalogue } from "@/lib/live-catalogue";
import { fromInstagram, restClips } from "./ReelClip";
import { ReelMedia } from "./ReelMedia";

type ReelsApi = { reels: Reel[]; groups: ReelGroup[]; open: (list: Reel[], index: number) => void };

const ReelsContext = createContext<ReelsApi | null>(null);

export function useReels() {
  const ctx = useContext(ReelsContext);
  if (!ctx) throw new Error("useReels must be used inside <ReelViewerProvider>");
  return ctx;
}

export function ReelViewerProvider({ reels: built, children }: { reels: Reel[]; children: React.ReactNode }) {
  const [live, setLive] = useState<{ reels: Reel[]; groups: ReelGroup[] }>({ reels: built, groups: [] });
  const [watching, setWatching] = useState<{ list: Reel[]; index: number } | null>(null);
  const close = useCallback(() => setWatching(null), []);
  const setIndex = useCallback((index: number) => setWatching((w) => w && { ...w, index }), []);
  const open = useCallback((list: Reel[], index: number) => setWatching({ list, index }), []);
  const home = usePathname() === "/";

  // Reels from the connected Instagram account replace the built-in list.
  useEffect(() => {
    if (!SHOP_ON || !home) return;
    const stop = new AbortController();
    api<{ reels: Reel[]; groups: ReelGroup[] }>("reels", { signal: stop.signal }).then((r) => r.reels.length && setLive(r), () => {});
    return () => stop.abort();
  }, [home]);

  return (
    <ReelsContext.Provider value={{ ...live, open }}>
      {children}
      {watching && <Viewer reels={watching.list} index={watching.index} setIndex={setIndex} onClose={close} />}
    </ReelsContext.Provider>
  );
}

/** Full-screen, Instagram-Stories-style viewer with progress bars, tap/swipe navigation and sound. */
function Viewer({
  reels,
  index,
  setIndex,
  onClose,
}: {
  reels: Reel[];
  index: number;
  setIndex: (i: number) => void;
  onClose: () => void;
}) {
  const reel = reels[index];
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const { addToCart } = useStore();
  const saree = useCatalogue().products.find((p) => p.slug === reel.saree);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const next = useCallback(() => {
    setProgress(0);
    if (index < reels.length - 1) setIndex(index + 1);
    else onClose();
  }, [index, reels.length, setIndex, onClose]);

  const prev = useCallback(() => {
    setProgress(0);
    setIndex(Math.max(0, index - 1));
  }, [index, setIndex]);

  // Scroll lock, focus and keyboard.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    restClips(true);
    return () => {
      restClips(false);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key !== "Tab") return;
      // Tab stays inside while the reel is open.
      const all = [...(dialog.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])].filter((el) => el.offsetParent);
      const [first, last] = [all[0], all[all.length - 1]];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`SAAJ reels: ${reel.title}`}
      className="fixed inset-0 z-[80] flex animate-fade-in flex-col items-center justify-center bg-navy-950/96 backdrop-blur-sm"
    >
      {/* Ambient blurred backdrop of the current reel */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden opacity-30">
        <Image src={reel.poster} alt="" fill sizes="100vw" unoptimized={fromInstagram(reel)} className="scale-125 object-cover blur-3xl" />
      </div>

      <div className="relative flex h-dvh w-full max-w-[440px] flex-col px-3 pt-3 pb-4 md:h-[min(94dvh,880px)] md:px-0">
        {/* Progress */}
        <div className="flex gap-1" aria-hidden>
          {reels.map((r, i) => (
            <span key={r.code} className="h-[3px] flex-1 overflow-hidden rounded-full bg-ivory-50/25">
              <span
                className="block h-full bg-white transition-[width] duration-200 ease-linear"
                style={{ width: i < index ? "100%" : i === index ? `${progress * 100}%` : "0%" }}
              />
            </span>
          ))}
        </div>

        {/* Header */}
        <div className="mt-3 flex items-center gap-3 text-ivory-50">
          <Roundel className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{site.instagram.handle}</p>
            <p className="truncate text-[0.95rem] leading-snug text-white/75">{reel.title}</p>
          </div>
          {!reel.silent && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="grid size-11 place-items-center rounded-full text-ivory-50 hover:bg-ivory-50/10"
              aria-label={muted ? "Unmute" : "Mute"}
              aria-pressed={!muted}
            >
              <SoundIcon muted={muted} />
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-full text-ivory-50 hover:bg-ivory-50/10"
            aria-label="Close reels"
          >
            <CloseIcon size={22} />
          </button>
        </div>

        {/* Media */}
        <div className="relative mt-3 min-h-0 flex-1">
          <div className="relative mx-auto aspect-[9/16] h-full max-w-full overflow-hidden rounded-2xl bg-navy-900 ">
            <ReelMedia
              key={reel.code}
              reel={reel}
              playing={!paused}
              muted={muted}
              loop={false}
              onEnded={next}
              onProgress={setProgress}
              sizes="440px"
              priority
            />
            {/* Tap zones: left = previous, right = next, hold = pause */}
            <div
              className="absolute inset-0 grid grid-cols-[1fr_2fr]"
              onTouchStart={(e) => {
                touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                setPaused(true);
              }}
              onTouchEnd={(e) => {
                setPaused(false);
                const start = touch.current;
                if (!start) return;
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = e.changedTouches[0].clientY - start.y;
                if (dy > 90) onClose();
                else if (dx < -50) next();
                else if (dx > 50) prev();
              }}
            >
              <button type="button" onClick={prev} aria-label="Previous reel" className="h-full" />
              <button type="button" onClick={next} aria-label="Next reel" className="h-full" />
            </div>
          </div>

          {/* Desktop arrows */}
          <button
            type="button"
            onClick={prev}
            disabled={index === 0}
            aria-label="Previous reel"
            className="absolute top-1/2 -left-16 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-ivory-50/30 text-ivory-50 transition hover:bg-ivory-50 hover:text-navy-900 disabled:opacity-20 md:grid"
          >
            <ArrowRightIcon size={22} strokeWidth={2} className="rotate-180" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label={index === reels.length - 1 ? "Close reels" : "Next reel"}
            className="absolute top-1/2 -right-16 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-ivory-50/30 text-ivory-50 transition hover:bg-ivory-50 hover:text-navy-900 md:grid"
          >
            <ArrowRightIcon size={22} strokeWidth={2} />
          </button>
        </div>

        {/* A reel that shows a saree sells that saree. The others lead to the shop. */}
        {saree && (
          <ProductLink slug={saree.slug} onClick={onClose} className="mt-3 flex min-h-11 items-center justify-between gap-4 text-white underline-offset-4 hover:underline">
            <span className="min-w-0 truncate pt-0.5 text-lg font-semibold">{saree.name}</span>
            <span className="shrink-0 pt-0.5 text-lg font-bold">
              <Price product={saree} />
            </span>
          </ProductLink>
        )}
        <div className={`grid grid-cols-2 gap-2 ${saree ? "mt-1.5" : "mt-4"}`}>
          {saree && !isSoldOut(saree) ? (
            <button
              type="button"
              className="btn-white !px-3"
              onClick={() => {
                onClose();
                addToCart(saree.slug);
              }}
            >
              Add to bag
            </button>
          ) : (
            <Link href="/shop" onClick={onClose} className="btn-white !px-3">
              Shop sarees
            </Link>
          )}
          <a
            href={whatsappLink(`Hello SAAJ! I saw your reel “${reel.title}” (${reelPermalink(reel.code)}) and would love to know more.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-whatsapp !px-3"
          >
            <WhatsAppIcon size={18} /> Ask about this
          </a>
        </div>
      </div>
    </div>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {muted ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" />}
    </svg>
  );
}
