"use client";

import Image from "next/image";
import { useEffect, useRef, type CSSProperties } from "react";
import { TopPosters } from "@/components/home/TopPosters";
import { Roundel } from "@/components/ui/Logo";
import { priceBands, type HomeContent, type Section } from "@/lib/home-content";
import { announcements } from "@/lib/site";
import { dateRange } from "@/lib/site-content";
import { CLOTH, priceOf, type AdminReel, type FullSaree, type NoticeEntry, type PosterEntry } from "./content-bits";
import { spot } from "./HomePhoto";
import { inr } from "./ui";

export type Part = Section | "notices" | "pictures" | "posters";

/** Fabrics come from the sarees on the website, the way the home page finds them (components/home/shown.ts): most sarees first, plain "Handloom" left out. */
export function fabricsOf(sarees: FullSaree[]) {
  const all = new Map<string, FullSaree[]>();
  for (const s of sarees) if (!s.hidden && s.fabric.trim() && !/^handloom$/i.test(s.fabric.trim()) && s.photos.length) all.set(s.fabric.trim(), [...(all.get(s.fabric.trim()) ?? []), s]);
  return [...all]
    .map(([name, list]) => ({ name, sarees: [...list].sort((a, b) => Number(a.stock === 0) - Number(b.stock === 0) || a.rank - b.rank) }))
    .sort((a, b) => b.sarees.length - a.sarees.length || a.sarees[0].rank - b.sarees[0].rank);
}
/** SAAJ's customers' reels: the group whose hashtag is #review. */
export const isCustomers = (r: AdminReel) => !r.hidden && r.tags.some((t) => t.startsWith("review"));

/** The home page as a customer's phone will show it, drawn from what is being typed. It jumps to the part being changed. */
export function HomePreview({ home, sarees, reels, notices, posters, part }: { home: HomeContent; sarees: FullSaree[]; reels: AdminReel[]; notices: NoticeEntry[]; posters: PosterEntry[]; part: Part | null }) {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = page.current;
    const target = part && box?.querySelector<HTMLElement>(`[data-part="${part === "notices" ? "stalls" : part}"]`);
    if (!box || !target) return;
    box.scrollTop = Math.max(0, target.offsetTop - 90);
    target.classList.add("dh-hot");
    const t = setTimeout(() => target.classList.remove("dh-hot"), 1000);
    return () => (clearTimeout(t), target.classList.remove("dh-hot"));
  }, [part, home.order, home.off]);

  const shown = sarees.filter((s) => !s.hidden && s.photos.length);
  const bySlug = new Map(shown.map((s) => [s.slug, s]));
  const on = notices.filter((n) => n.active && !n.over);
  const bar = on.find((n) => n.inBar);
  const up = posters.filter((p) => p.state === "showing");
  const popup = part === "notices" && on.find((n) => n.inPopup);
  const picture = (s: FullSaree, w: number, h: number) => <Image src={s.photos[0].src} alt="" width={w} height={h} sizes={`${w}px`} className={CLOTH} />;

  const section: Record<Section, () => React.ReactNode> = {
    hero: () => (
      <>
        <div className="dh-pan">
          <div>
            <Image src={home.photo} alt="" fill sizes="560px" className="object-cover" />
            {home.tags.map((t, i) => {
              const s = bySlug.get(t.slug);
              if (!s || s.stock === 0) return null;
              const { side, style } = spot(t, 72);
              return (
                <div key={i} className={`dh-pp ${side ? "dh-flip" : ""}`} style={style}>
                  <i />
                  <span>{s.price == null ? "Ask" : inr(s.price)}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="dh-t">
          <h4>{home.title}</h4>
          {home.text}
          <div className="dh-go">{home.button}</div>
        </div>
      </>
    ),
    fabrics: () => (
      <div className="dh-ar">
        {fabricsOf(shown).filter((f) => !home.fabricsOff.includes(f.name)).slice(0, 8).map((f) => (
          <div key={f.name}>
            {picture(f.sarees.find((s) => s.slug === home.fabricPictures[f.name]) ?? f.sarees[0], 64, 68)}
            {f.name}
          </div>
        ))}
      </div>
    ),
    fresh: () => {
      const picks = home.freshPicks.map((x) => bySlug.get(x)).filter((s) => s !== undefined);
      return (
        <>
          <div className="dh-t"><h4>{home.freshTitle}</h4></div>
          <div className="dh-g">
            {(picks.length ? picks : shown).slice(0, 4).map((s) => (
              <div key={s.slug}>
                {picture(s, 150, 210)}
                <b>{s.name}</b>
                {priceOf(s)}
              </div>
            ))}
          </div>
        </>
      );
    },
    prices: () => (
      <div className="dh-dr">
        {priceBands(home).map((b) => {
          const its = shown.filter((s) => s.price != null && b.test(s.price)).sort((x, y) => (y.price ?? 0) - (x.price ?? 0));
          return (
            <div key={b.id}>
              {its[0] && picture(its[0], 90, 112)}
              <span className="block">{b.label}</span>
              <small className="text-xs font-semibold">{its.length} {its.length === 1 ? "saree" : "sarees"}</small>
            </div>
          );
        })}
      </div>
    ),
    reels: () => (
      <div className="bg-navy-800 text-white">
        <div className="dh-t"><h4 className="!text-white">{home.reelsTitle}</h4></div>
        <div className="dh-rr">
          {reels.filter((r) => !r.hidden && r.saree && bySlug.has(r.saree)).slice(0, 5).map((r) => (
            <div key={r.id}>
              <Image src={r.poster} alt="" width={104} height={150} unoptimized />
              <p>{bySlug.get(r.saree!)!.name}<br /><b>{priceOf(bySlug.get(r.saree!)!)}</b></p>
            </div>
          ))}
        </div>
      </div>
    ),
    customers: () => (
      <>
        <div className="dh-t"><h4>{home.customersTitle}</h4></div>
        <div className="dh-rr">{reels.filter(isCustomers).slice(0, 5).map((r) => <div key={r.id}><Image src={r.poster} alt="" width={104} height={150} unoptimized /></div>)}</div>
      </>
    ),
    stalls: () => (
      <div className="dh-stall">
        <h4>{home.stallsTitle}</h4>
        {on.filter((n) => n.inHome).map((n) => (
          <div key={n.id} className="my-2 rounded-md bg-navy-800 px-3 pt-2.5 pb-2 text-white">
            {n.title}
            {[dateRange(n), n.place].filter(Boolean).map((x) => <span key={x} className="block font-medium">{x}</span>)}
          </div>
        ))}
        {home.stalls.filter((s) => s.town).map((s, i) => (
          <div key={i} className="border-t-[1.5px] border-navy-800 pt-1.5 pb-1"><b>{s.town}</b> {s.place}<span className="block font-medium">{s.days}</span></div>
        ))}
      </div>
    ),
    about: () => (
      <div className="bg-blush">
        <div className="dh-t"><h4>{home.aboutTitle}</h4>{home.aboutText}</div>
        <Image src={home.aboutPhoto} alt="" width={360} height={190} sizes="360px" className="h-[190px] w-full object-cover" />
      </div>
    ),
  };

  return (
    <div className="dh-phone" role="img" aria-label="Preview of the home page on a phone" style={{ "--b": "none" } as CSSProperties}>
      <div ref={page} className="dh-sc relative" tabIndex={-1} aria-hidden>
        <div className="dh-b1">{bar ? [bar.title, dateRange(bar), bar.place].filter(Boolean).join(", ") : announcements[0]?.text}</div>
        <div className="dh-b2"><Roundel className="size-8" /><span>SAAJ</span></div>
        {up.length > 0 && <section data-part="posters" inert style={{ "--tp": "410px", "--pad": "13px" } as CSSProperties}><TopPosters posters={up} /></section>}
        {home.order.filter((s) => !home.off.includes(s) && !(s === "hero" && up.length)).map((s) => <section key={s} data-part={s}>{section[s]()}</section>)}
      </div>
      {popup && (
        <div className="dh-pop" aria-hidden>
          <div>
            {popup.photo && <Image src={popup.photo} alt="" width={320} height={180} sizes="320px" />}
            <div className="dh-t"><h4>{popup.title}</h4>{popup.message || [dateRange(popup), popup.place].filter(Boolean).join(", ")}{popup.buttonLabel && <div className="dh-go">{popup.buttonLabel}</div>}</div>
          </div>
        </div>
      )}
    </div>
  );
}
