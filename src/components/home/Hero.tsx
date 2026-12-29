"use client";

import { getImageProps } from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SmartLink } from "@/components/ui/SmartLink";
import { slidesToShow, useSiteContent, type HeroContent } from "@/lib/site-content";

const SECONDS = 6;
const never = () => () => {};

/**
 * First screen: up to six slides the team makes in the dashboard. They change by themselves,
 * follow the finger, and can be paused. The first one is written into the page by the server
 * (the data-hero marks, server/src/pages.ts), so nothing flashes while the page loads.
 */
export function Hero() {
  const slides = slidesToShow(useSiteContent().slides);
  // The page was built before the team chose how many slides there are, so the first draw has just the first one.
  const started = useSyncExternalStore(never, () => true, () => false);
  const n = started ? slides.length : 1;
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(true);
  /** Later slides wait for the first photo, so they never slow the opening. */
  const [rest, setRest] = useState(false);
  const active = at % n;
  const from = useRef<{ x: number; y: number } | null>(null);
  const go = (by: number) => setAt((a) => (a + by + n) % n);

  useEffect(() => {
    const wish = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setCalm(wish.matches);
    read();
    wish.addEventListener("change", read);
    const t = setTimeout(() => setRest(true), 1200);
    return () => {
      wish.removeEventListener("change", read);
      clearTimeout(t);
    };
  }, []);

  return (
    <section
      aria-roledescription={n > 1 ? "carousel" : undefined}
      aria-label="Featured"
      className="relative isolate h-[clamp(24.5rem,calc(100svh-11.1rem),54rem)] touch-pan-y overflow-hidden bg-navy-800 md:h-[clamp(34rem,calc(100svh-7.75rem),54rem)]"
      onPointerDown={(e) => (from.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = from.current;
        from.current = null;
        if (!s || n < 2) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.4) go(dx < 0 ? 1 : -1);
      }}
    >
      {slides.map((slide, i) => (i === 0 || rest ? <Slide key={i} slide={slide} first={i === 0} shown={i === active} /> : null))}

      {n > 1 && (
        <div className="absolute inset-x-0 bottom-0 z-10">
          <div className={`container-saaj flex items-center gap-1 pb-3 md:pb-7 ${slides[active].words === "dark" ? "text-navy-800" : "text-white"}`}>
            {slides.map((s, i) => (
              <button key={i} type="button" aria-label={`Show slide ${i + 1} of ${n}: ${s.title} ${s.accent}`} aria-current={i === active} onClick={() => setAt(i)} className="flex h-11 flex-1 items-center md:w-20 md:flex-none">
                <span className="block h-[3px] w-full overflow-hidden rounded-full bg-current/30">
                  <span
                    key={`${active}-${i}`}
                    className={`block h-full origin-left bg-current ${i === active && !calm ? "animate-fill" : i === active ? "" : "scale-x-0"}`}
                    style={i === active && !calm ? { animationDuration: `${SECONDS}s`, animationPlayState: paused ? "paused" : "running" } : undefined}
                    onAnimationEnd={() => i === active && go(1)}
                  />
                </span>
              </button>
            ))}
            {!calm && (
              <button type="button" aria-label={paused ? "Play the slides" : "Pause the slides"} onClick={() => setPaused((p) => !p)} className="grid size-11 shrink-0 place-items-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  {paused ? <path d="M8.5 5.5v13l10-6.5z" fill="currentColor" stroke="none" /> : <path d="M9 6v12M15 6v12" />}
                </svg>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Slide({ slide, first, shown }: { slide: HeroContent; first: boolean; shown: boolean }) {
  const shared = { alt: "", sizes: "100vw", priority: first } as const;
  const wide = getImageProps({ ...shared, src: slide.photoComputer, width: 1920, height: 1280 }).props;
  const tall = getImageProps({ ...shared, src: slide.photoPhone, width: 1200, height: 1800 }).props;
  const mark = (name: string) => (first ? { "data-hero": name } : {});
  const Heading = first ? "h1" : "h2";

  return (
    <div
      {...mark("section")}
      data-words={slide.words}
      role="group"
      aria-hidden={!shown}
      inert={!shown}
      className={`group/hero absolute inset-0 flex text-white transition-opacity duration-700 ease-out data-[words=dark]:text-navy-800 ${shown ? "opacity-100" : "opacity-0"}`}
    >
      <picture>
        <source {...mark("computer")} media="(min-width: 768px)" srcSet={wide.srcSet} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps; the words beside it say what this is */}
        <img {...mark("phone")} {...tall} draggable={false} fetchPriority={first ? "high" : "low"} className="absolute inset-0 -z-10 size-full object-cover object-top md:object-[70%_35%]" />
      </picture>
      <div className="container-saaj flex flex-col justify-between pt-7 pb-17 md:justify-center md:py-0">
        <div className="md:max-w-[44rem]">
          <Heading className="text-[clamp(1.9rem,10.6vw,3rem)] leading-[1.02] !text-current md:text-[3.4rem] lg:text-[4rem] xl:text-[4.9rem]">
            <span {...mark("title")}>{slide.title}</span>{" "}
            <em {...mark("accent")} className="block text-rose-200 group-data-[words=dark]/hero:text-rose-600">
              {slide.accent}
            </em>
          </Heading>
          <p {...mark("text")} className="mt-2.5 max-w-[19rem] text-base leading-snug md:mt-6 md:max-w-[19rem] md:text-xl md:leading-relaxed lg:max-w-lg">
            {slide.text}
          </p>
        </div>
        <SmartLink
          {...mark("button")}
          href={slide.buttonLink}
          className="btn-white min-h-13 text-[1.05rem] group-data-[words=dark]/hero:bg-rose-600 group-data-[words=dark]/hero:text-white md:mt-9 md:min-h-14 md:self-start md:px-9 md:text-lg"
        >
          {slide.button}
        </SmartLink>
      </div>
    </div>
  );
}
