"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { asset } from "@/lib/asset";
import type { Reel } from "@/lib/reels";

/**
 * Only a few clips play at the same time, and only the ones on screen, so the page stays smooth and light on data.
 * The others show their cover. A video is fetched the first time its clip gets a turn, never before.
 */
const near = new Set<HTMLVideoElement>();
const playing = new Set<HTMLVideoElement>();
let watcher: IntersectionObserver | null = null;
let resting = false;

const most = () => (window.innerWidth < 900 ? 2 : 4);
const quiet = () => {
  const link = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(link?.saveData) || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

const stop = (v: HTMLVideoElement) => {
  playing.delete(v);
  v.pause();
};
function fill() {
  if (resting || document.hidden) return;
  for (const v of near) {
    if (playing.size >= most()) return;
    if (playing.has(v)) continue;
    if (!v.src) v.src = v.dataset.src ?? "";
    playing.add(v);
    v.play().catch(() => playing.delete(v));
  }
}
/** While a reel is open full screen, the ones behind it stop. */
export function restClips(rest: boolean) {
  resting = rest;
  if (rest) [...playing].forEach(stop);
  else fill();
}
function watch(v: HTMLVideoElement) {
  watcher ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (isIntersecting) near.add(video);
        else {
          near.delete(video);
          stop(video);
        }
      }
      fill();
    },
    { threshold: 0.35 },
  );
  watcher.observe(v);
  return () => {
    watcher?.unobserve(v);
    near.delete(v);
    stop(v);
  };
}

/** Instagram's own covers come in one size, so there is nothing to choose from. */
export const fromInstagram = (reel: Reel) => reel.poster.startsWith("/api/");

/**
 * A reel's cover, with the clip playing over it (without sound) when it is on screen. Fills its frame.
 * Instagram's covers are large, so each one appears when it is complete, with `behind` (the saree's own photo) until then.
 */
export function ReelClip({ reel, sizes, behind }: { reel: Reel; sizes: string; behind?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [moving, setMoving] = useState(false);
  const [here, setHere] = useState(false);
  const place = useRef<HTMLSpanElement>(null);
  const [close, setClose] = useState(false);

  // Instagram's covers weigh a few hundred KB each, so one is fetched only when the visitor gets near it.
  useEffect(() => {
    if (!place.current) return;
    const eye = new IntersectionObserver(([e]) => e.isIntersecting && (setClose(true), eye.disconnect()), { rootMargin: "900px 200px" });
    eye.observe(place.current);
    return () => eye.disconnect();
  }, []);

  useEffect(() => {
    const v = ref.current;
    if (!v || quiet()) return;
    return watch(v);
  }, [reel.video]);

  return (
    <>
      <span ref={place} aria-hidden className="absolute inset-0" />
      {behind && !here && <Image src={behind} alt="" fill sizes={sizes} className="object-cover object-top" />}
      {close && <Image src={reel.poster} alt="" fill sizes={sizes} unoptimized={fromInstagram(reel)} onLoad={() => setHere(true)} className={`object-cover transition-opacity duration-300 ${here ? "" : "opacity-0"}`} />}
      {reel.video && (
        <video
          ref={ref}
          data-src={asset(reel.video)}
          muted
          loop
          playsInline
          preload="none"
          tabIndex={-1}
          aria-hidden
          onPlaying={() => setMoving(true)}
          className={`absolute inset-0 transition-opacity duration-300 ${moving ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </>
  );
}
