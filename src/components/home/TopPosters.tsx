"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { topPostersHtml, type ShownPoster } from "@/lib/top-posters";

/** How long each poster stays before the next one comes. */
const STAY = 6500;

/**
 * Full-width posters at the very top. The server has already written them into the page (server/src/pages.ts), letter for letter
 * what topPostersHtml makes, so React finds what it expects. This part adds the turning, the buttons and quick page changes.
 */
export function TopPosters({ posters }: { posters: ShownPoster[] }) {
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const html = useMemo(() => topPostersHtml(posters), [posters]);

  useEffect(() => {
    const el = box.current;
    const rail = el?.querySelector<HTMLElement>(".sj-tp-rail");
    if (!el || !rail || rail.children.length < 2) return;
    const all = rail.children.length;
    const dots = [...el.querySelectorAll(".sj-tp-bar i")];
    const pause = el.querySelector<HTMLButtonElement>('[data-tp="pause"]');
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let resting = calm;
    let busy = false;
    const at = () => Math.round(rail.scrollLeft / rail.clientWidth);
    const to = (i: number) => rail.scrollTo({ left: ((i + all) % all) * rail.clientWidth, behavior: calm ? "instant" : "smooth" });
    const rest = (yes: boolean) => {
      resting = yes;
      pause?.setAttribute("aria-pressed", String(yes));
      pause?.setAttribute("aria-label", yes ? "Let the posters move" : "Stop the posters from moving");
    };
    rest(resting);
    const mark = () => dots.forEach((d, i) => d.classList.toggle("sj-on", i === at()));
    const press = (e: Event) => {
      const what = (e.target as Element).closest<HTMLElement>("[data-tp]")?.dataset.tp;
      if (what === "pause") rest(!resting);
      else if (what) {
        rest(true);
        to(at() + (what === "next" ? 1 : -1));
      }
    };
    // Someone reading, pointing or swiping is never pulled along.
    const hold = () => (busy = true);
    const free = () => (busy = false);
    const swipe = () => rest(true);
    const timer = setInterval(() => !resting && !busy && document.visibilityState === "visible" && el.getBoundingClientRect().bottom > 0 && to(at() + 1), STAY);
    rail.addEventListener("scroll", mark, { passive: true });
    rail.addEventListener("touchstart", swipe, { passive: true });
    el.addEventListener("click", press);
    el.addEventListener("pointerenter", hold);
    el.addEventListener("pointerleave", free);
    el.addEventListener("focusin", hold);
    el.addEventListener("focusout", free);
    return () => {
      clearInterval(timer);
      rail.removeEventListener("scroll", mark);
      rail.removeEventListener("touchstart", swipe);
      el.removeEventListener("click", press);
      el.removeEventListener("pointerenter", hold);
      el.removeEventListener("pointerleave", free);
      el.removeEventListener("focusin", hold);
      el.removeEventListener("focusout", free);
    };
  }, [html]);

  return (
    <div
      ref={box}
      data-top-posters
      className="sj-tops"
      role="region"
      aria-label="Featured"
      suppressHydrationWarning
      // Our own pages open without a full reload, as every other link does.
      onClick={(e) => {
        const a = (e.target as Element).closest("a");
        const href = a?.getAttribute("href");
        if (!href?.startsWith("/") || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.push(href);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
