"use client";

import Image from "next/image";
import { useMemo, useRef, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";
import { HOME, type HomeContent, type Tag } from "@/lib/home-content";
import { FACE, SareeSelect, type FullSaree } from "./content-bits";
import { PhotoButton } from "./PhotoButton";
import { Field, button, input, inr } from "./ui";

const MOST = 12;
/** Wide photos that are ready to use. */
const READY = [
  { src: "/site/h-veranda.webp", name: "Three women on a veranda" },
  { src: "/site/h-line.webp", name: "Sarees on a line at sunset" },
  { src: "/site/b-festive.webp", name: "Peacock blue saree by lamplight" },
  { src: "/site/b-everyday.webp", name: "Lilac saree on a sunny veranda" },
];
const keepIn = (n: number, low: number, high: number) => Math.round(Math.min(high, Math.max(low, n)) * 10) / 10;
/** Near the right edge a tag opens to the left, so its price is never cut off. */
export const spot = (t: Pick<Tag, "x" | "y">, edge = 62) => ({ side: t.x > edge, style: { top: `${t.y}%`, ...(t.x > edge ? { right: `${100 - t.x}%` } : { left: `${t.x}%` }) } });
export const tagPrice = (s: FullSaree | undefined) => (!s ? "Deleted" : s.hidden ? "Hidden" : s.stock === 0 ? "Sold out" : s.price == null ? "Ask" : inr(s.price));

/** The first thing visitors see: the photo, its price tags and its words. */
export function HomePhoto({ home, live, sarees, set }: { home: HomeContent; live: HomeContent; sarees: FullSaree[]; set: (change: Partial<HomeContent>) => void }) {
  const [at, setAt] = useState(0);
  const [moving, setMoving] = useState<Tag & { i: number } | null>(null);
  /** The last thing that happened. It goes away when the tags change again. */
  const [said, setSaid] = useState<{ text: string; tags: Tag[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ i: number; x: number; y: number; /** From the tag's dot to the finger, so a tag never jumps when it is picked up. */ dx: number; dy: number } | null>(null);
  /** Tags belong to a photo, so going back to an earlier photo brings its tags back. */
  const [tagsOf, setTagsOf] = useState<Record<string, Tag[]>>({ [HOME.photo]: HOME.tags, [live.photo]: live.tags });
  const bySlug = useMemo(() => new Map(sarees.map((s) => [s.slug, s])), [sarees]);
  const { tags, photo } = home;
  const say = (text: string, about = tags) => setSaid({ text, tags: about });

  const where = (e: { clientX: number; clientY: number }, dx = 0, dy = 0) => {
    const r = box.current!.getBoundingClientRect();
    return { x: keepIn(((e.clientX - dx - r.left) / r.width) * 100, 3, 97), y: keepIn(((e.clientY - dy - r.top) / r.height) * 100, 4, 96) };
  };
  const place = (x: number, y: number) => {
    if (tags.length >= MOST) return say(`There are ${MOST} price tags already. Remove one first.`);
    const used = new Set(tags.map((t) => t.slug));
    const next = sarees.find((s) => !s.hidden && s.stock !== 0 && !used.has(s.slug));
    if (!next) return say(sarees.length ? "Every saree that is on the website already has a tag." : "Add a saree first, then it can have a price tag.");
    const more = [...tags, { slug: next.slug, x, y }];
    set({ tags: more });
    setAt(tags.length);
    say(`Price tag added for ${next.name}. Choose another saree below if that isn't the one.`, more);
  };
  const change = (i: number, part: Partial<Tag>) => set({ tags: tags.map((t, n) => (n === i ? { ...t, ...part } : t)) });
  const remove = (i: number) => {
    const fewer = tags.filter((_, n) => n !== i);
    set({ tags: fewer });
    setAt((n) => Math.max(0, n > i ? n - 1 : Math.min(n, tags.length - 2)));
    say("Price tag removed.", fewer);
  };
  const use = (src: string) => {
    if (src === photo) return;
    setTagsOf((all) => ({ ...all, [photo]: tags }));
    const its = tagsOf[src] ?? [];
    set({ photo: src, tags: its });
    setAt(0);
    say(its.length ? "" : "Tap the new photo to put price tags on it.", its);
  };
  const words = (key: "title" | "text" | "button" | "buttonLink", label: string, max: number, hint?: string) => (
    <Field label={label} hint={hint}>{(id) => <input id={id} value={home[key]} maxLength={max} onChange={(e) => set({ [key]: e.target.value })} className={input} />}</Field>
  );

  return (
    <>
      <p>
        <b>Tap the photo to put a price tag there.</b> Drag a tag to move it. The price comes from the saree, so it is always right. A saree that is sold out or hidden loses its tag by itself.
      </p>
      <div ref={box} className="dh-tagger aspect-[3/2]">
        <Image src={photo} alt="" fill sizes="(min-width: 1200px) 760px, 100vw" className="pointer-events-none object-cover" />
        <button
          type="button"
          className="absolute inset-0 cursor-copy rounded-[10px] -outline-offset-4"
          aria-label="Put a price tag on the photo"
          onClick={(e) => {
            // Enter or space has no place of its own, so the tag starts near the middle.
            if (e.detail === 0) return place(keepIn(50 + tags.length * 2, 3, 97), 50);
            const p = where(e);
            place(p.x, p.y);
          }}
        />
        {tags.map((t, i) => {
          const now = moving?.i === i ? moving : t;
          const { side, style } = spot(now);
          const s = bySlug.get(t.slug);
          return (
            <button
              key={i}
              type="button"
              style={style}
              className={`dh-tg text-left after:absolute after:-inset-1.5 ${side ? "dh-flip" : ""} ${i === at ? "dh-sel" : ""}`}
              aria-label={`Price tag ${i + 1}, ${s?.name ?? "deleted saree"}, ${tagPrice(s)}. Arrow keys move it, Delete removes it.`}
              aria-pressed={i === at}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = box.current!.getBoundingClientRect();
                start.current = { i, x: e.clientX, y: e.clientY, dx: e.clientX - r.left - (t.x / 100) * r.width, dy: e.clientY - r.top - (t.y / 100) * r.height };
                setAt(i);
              }}
              onPointerMove={(e) => {
                const s0 = start.current;
                if (!s0 || (!moving && Math.hypot(e.clientX - s0.x, e.clientY - s0.y) < 5)) return;
                setMoving({ ...t, ...where(e, s0.dx, s0.dy), i });
              }}
              onPointerUp={() => {
                if (moving) change(i, { x: moving.x, y: moving.y });
                start.current = null;
                setMoving(null);
              }}
              onPointerCancel={() => ((start.current = null), setMoving(null))}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 5 : 1;
                const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
                if (by) {
                  e.preventDefault();
                  setAt(i);
                  change(i, { x: keepIn(t.x + by[0], 3, 97), y: keepIn(t.y + by[1], 4, 96) });
                } else if (e.key === "Delete" || e.key === "Backspace") {
                  e.preventDefault();
                  remove(i);
                }
              }}
            >
              <i />
              <span>
                <small className={i === at ? "" : "max-[799px]:!hidden"}>{s ? s.name.split(" ").slice(0, 2).join(" ") : "Saree"}</small>
                {tagPrice(s)}
              </span>
            </button>
          );
        })}
      </div>
      <p role="status" className="-mt-2 text-ink-soft empty:hidden">{said?.tags === tags && said.text}</p>

      {tags.length > 0 && (
        <ul className="grid gap-3">
          {tags.map((t, i) => {
            const s = bySlug.get(t.slug);
            return (
              <li key={i} className={`dh-tagrow !items-end rounded-lg p-2 ${i === at ? "bg-blush/60" : "bg-ivory-100"}`} onFocus={() => setAt(i)} onPointerDown={() => setAt(i)}>
                <span className="relative h-14.5 w-11.5 overflow-hidden rounded-md bg-ivory-200">{s?.photos[0] && <Image src={s.photos[0].src} alt="" fill sizes="46px" className={FACE} />}</span>
                <Field label={`Saree on tag ${i + 1}`}>{(id) => <SareeSelect id={id} value={t.slug} sarees={sarees} onPick={(slug) => change(i, { slug })} />}</Field>
                <button type="button" className={`${button.quiet} !min-h-13 max-sm:!px-3`} onClick={() => remove(i)} aria-label={`Remove tag ${i + 1}`}>
                  <CloseIcon size={20} className="sm:hidden" />
                  <span className="max-sm:hidden">Remove</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <p className="field-label">Photo</p>
        <div className="dh-pick" role="group" aria-label="Photo">
          {[...READY, ...(READY.some((r) => r.src === photo) ? [] : [{ src: photo, name: "Your photo" }])].map((r) => (
            <button key={r.src} type="button" aria-label={r.name} aria-pressed={r.src === photo} onClick={() => use(r.src)} className="relative !w-36 bg-ivory-200">
              <Image src={r.src} alt="" fill sizes="144px" className="object-cover" />
            </button>
          ))}
        </div>
        <div className="mt-2 grid items-end gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
          <PhotoButton label="Upload a photo" onPhoto={use} />
          <Field label="Or use a saree's photo">
            {(id) => (
              <SareeSelect id={id} value="" none="Choose a saree" sarees={sarees} onPick={(slug) => {
                const p = bySlug.get(slug)?.photos[0];
                if (p) use(p.src);
              }} />
            )}
          </Field>
        </div>
        <p className="mt-2 text-ink-soft">A wide photo works best: about one and a half times as wide as it is tall. Phones show the middle and slide to the sides.</p>
      </div>

      {words("title", "Big words", 80)}
      {words("text", "Small line under them", 160)}
      <div className="grid gap-3 sm:grid-cols-2">
        {words("button", "Button", 30)}
        {words("buttonLink", "Button opens", 500, "A page such as /shop, or a full https link.")}
      </div>
    </>
  );
}
