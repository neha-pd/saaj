"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { InstagramIcon, PlayIcon } from "@/components/ui/Icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { reelMonth, reelPermalink, type Reel } from "@/lib/reels";
import { site } from "@/lib/site";
import { ReelMedia } from "./ReelMedia";
import { useReels } from "./ReelViewer";

const COVER_SECONDS = 6;
/** How far the finger travels to move one reel along, as a share of a card's width. */
const STEP = 0.74;

/**
 * SAAJ in motion: reels on a curved 3D stage that follows the finger. The middle one
 * plays, the light behind the stage takes its colours, and it hands over when it ends.
 */
export function ReelTheatre() {
  const { reels, groups } = useReels();
  const [picked, setPicked] = useState("all");
  const group = groups.some((g) => g.tag === picked) ? picked : "all";
  const list = group === "all" ? reels : reels.filter((r) => r.tags.includes(group));
  if (!reels.length) return null;

  return (
    <section aria-labelledby="reels-heading" className="relative isolate overflow-hidden bg-navy-900 py-14 text-white md:py-24">
      <div className="container-saaj relative">
        <SectionHeading id="reels-heading" accent="in motion" tone="light" intro="The drape, the shimmer and the stalls, straight from our Instagram.">
          SAAJ
        </SectionHeading>
        {groups.length > 1 && (
          <div className="rail mt-5" role="group" aria-label="Choose reels">
            {[{ tag: "all", label: "All" }, ...groups].map((g) => (
              <button
                key={g.tag}
                type="button"
                aria-pressed={group === g.tag}
                onClick={() => setPicked(g.tag)}
                className={`min-h-11 shrink-0 snap-start rounded-full px-5 text-[0.95rem] font-medium transition-colors ${group === g.tag ? "bg-white text-navy-900" : "border border-white/35 text-white hover:border-white"}`}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <Stage key={`${group}-${list.length}`} list={list} />
    </section>
  );
}

function Stage({ list }: { list: Reel[] }) {
  const { open } = useReels();
  const n = list.length;
  const loops = n >= 5; // with fewer, the same reel would show on both sides
  const [active, setActive] = useState(0);
  const [drag, setDrag] = useState(0); // in cards, -1 to 1 and beyond
  const [dragging, setDragging] = useState(false);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [calm, setCalm] = useState(true); // no automatic movement until we know the visitor allows it
  const [progress, setProgress] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; at: number; width: number; moved: boolean } | null>(null);

  const go = useCallback(
    (by: number) => {
      setProgress(0);
      setActive((a) => (loops || by === 1 ? (a + by + n) % n : Math.min(n - 1, Math.max(0, a + by))));
    },
    [loops, n],
  );

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.45 });
    io.observe(el);
    const wish = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setCalm(wish.matches);
    read();
    wish.addEventListener("change", read);
    return () => {
      io.disconnect();
      wish.removeEventListener("change", read);
    };
  }, []);

  const playing = inView && !calm && !paused && !dragging;
  const current = list[active];

  const release = () => {
    const t = touch.current;
    touch.current = null;
    setDragging(false);
    if (!t?.moved) return;
    const quick = performance.now() - t.at < 260 && Math.abs(drag) > 0.12;
    const by = quick ? -Math.sign(drag) : -Math.round(drag);
    setDrag(0);
    if (by) go(by);
  };

  return (
    <>
      {/* The stage light: the current cover, blown up and blurred. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <Image key={current.code} src={current.poster} alt="" fill sizes="64px" className="scale-150 animate-fade-in object-cover opacity-45 blur-3xl saturate-150" />
        <div className="absolute inset-0 bg-navy-900/55" />
      </div>

      <div
        ref={stage}
        role="group"
        aria-roledescription="carousel"
        aria-label="SAAJ reels"
        className={`relative mt-7 h-[min(66svh,31rem)] touch-pan-y select-none [perspective:1100px] md:mt-12 md:h-[36rem] ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        onPointerDown={(e) => {
          if (e.button) return;
          const card = e.currentTarget.querySelector<HTMLElement>("[data-card]");
          touch.current = { x: e.clientX, at: performance.now(), width: (card?.offsetWidth ?? 260) * STEP, moved: false };
        }}
        onPointerMove={(e) => {
          const t = touch.current;
          if (!t) return;
          const dx = e.clientX - t.x;
          if (!t.moved && Math.abs(dx) < 7) return;
          if (!t.moved) {
            t.moved = true;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          const atEdge = !loops && ((active === 0 && dx > 0) || (active === n - 1 && dx < 0));
          setDrag((dx / t.width) * (atEdge ? 0.3 : 1));
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {list.map((reel, i) => {
          let off = i - active;
          if (loops) {
            off = (off + n) % n;
            if (off > n / 2) off -= n;
          }
          const place = off + drag;
          const far = Math.abs(place);
          const front = off === 0;
          if (far > 3) return null;
          return (
            <div
              key={reel.code}
              data-card
              aria-hidden={!front}
              className="absolute top-0 left-1/2 aspect-[9/16] h-full will-change-transform"
              style={{
                transform: `translateX(calc(-50% + ${place * STEP * 100}%)) translateZ(${-far * 170}px) rotateY(${Math.max(-1.5, Math.min(1.5, place)) * -30}deg)`,
                opacity: far > 2 ? Math.max(0, 3 - far) : 1,
                zIndex: 20 - Math.round(far * 4),
                transition: dragging ? "none" : "transform 620ms var(--ease-silk), opacity 620ms var(--ease-silk)",
              }}
            >
              <button
                type="button"
                tabIndex={front ? 0 : -1}
                aria-label={!front ? `Show: ${reel.title}` : reel.video ? `Watch: ${reel.title}` : `Watch on Instagram: ${reel.title}`}
                onClick={(e) => {
                  // The end of a swipe also counts as a click in the browser: ignore it.
                  if (dragging || Math.abs(drag) > 0.02) return e.preventDefault();
                  if (!front) go(off);
                  // Instagram keeps back videos that use its songs, so those open there (in the app, on a phone).
                  else if (!reel.video) window.open(reelPermalink(reel.code), "_blank", "noopener,noreferrer");
                  else {
                    const films = list.filter((r) => r.video);
                    open(films, films.indexOf(reel));
                  }
                }}
                className={`relative block size-full overflow-hidden rounded-[1.6rem] bg-navy-950 ${front ? "shadow-[0_40px_90px_-30px_rgb(0_0_0/0.75)]" : ""}`}
              >
                <ReelMedia reel={reel} playing={front && playing} muted loop={false} onEnded={() => go(1)} onProgress={front ? setProgress : undefined} sizes="(min-width: 768px) 324px, 62vw" />
                <span aria-hidden className="absolute inset-0 bg-navy-950 transition-opacity duration-500" style={{ opacity: Math.min(0.62, far * 0.42) }} />
                {front && (
                  <>
                    <span aria-hidden className="absolute inset-x-4 top-4 h-1 overflow-hidden rounded-full bg-white/35">
                      {reel.video ? (
                        <span className="block h-full origin-left bg-white" style={{ transform: `scaleX(${progress})` }} />
                      ) : (
                        !calm && (
                          <span
                            className="block h-full origin-left animate-fill bg-white"
                            style={{ animationDuration: `${COVER_SECONDS}s`, animationPlayState: playing ? "running" : "paused" }}
                            onAnimationEnd={() => go(1)}
                          />
                        )
                      )}
                    </span>
                    <span aria-hidden className="absolute right-4 bottom-4 grid size-14 place-items-center rounded-full bg-white text-navy-900">
                      {reel.video ? <PlayIcon size={24} /> : <InstagramIcon size={26} />}
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="container-saaj mt-7 text-center">
        <p className="mx-auto min-h-[3.4rem] max-w-md font-display text-2xl leading-tight text-balance md:text-3xl" aria-live="polite">
          {current.title}
        </p>
        <p className="mt-1 min-h-6 text-white/75">{reelMonth(current) && `From ${reelMonth(current)}`}</p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <Round label="Previous reel" onClick={() => go(-1)} disabled={!loops && active === 0}>
            <path d="m14.5 5-7 7 7 7" />
          </Round>
          {!calm && (
            <Round label={paused ? "Play the reels" : "Pause the reels"} onClick={() => setPaused((p) => !p)}>
              {paused ? <path d="M8.5 5.5v13l10-6.5z" fill="currentColor" /> : <path d="M9 6v12M15 6v12" />}
            </Round>
          )}
          <Round label="Next reel" onClick={() => go(1)} disabled={!loops && active === n - 1}>
            <path d="m9.5 5 7 7-7 7" />
          </Round>
        </div>
        <a href={site.instagram.url} target="_blank" rel="noopener noreferrer" className="btn-outline-light mt-7">
          <InstagramIcon size={20} /> Follow on Instagram
        </a>
      </div>
    </>
  );
}

const Round = ({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="grid size-12 place-items-center rounded-full border border-white/35 transition-colors hover:border-white hover:bg-white/10 disabled:opacity-30">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  </button>
);
