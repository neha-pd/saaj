"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { TopPosters } from "@/components/home/TopPosters";
import { api } from "@/lib/shop-api";
import { MOST_POSTERS, NEW_POSTER, dayRange, type TopPoster } from "@/lib/top-posters";
import { SareeSelect, type FullSaree, type PosterEntry } from "./content-bits";
import { PhotoButton } from "./PhotoButton";
import { ConfirmButton, Field, Problem, button, choice, input, useAction } from "./ui";

type Draft = Omit<TopPoster, "id">;
const STATE = { showing: "Showing now", off: "Switched off", over: "Over, no longer shown", waiting: "Waiting for its day" } as const;
const SIDES = [["left", "Left"], ["center", "Middle"], ["right", "Right"]] as const;

/** The full-width posters at the top of the home page. Saved at once, so they are never mixed up with the home page's draft. */
export function TopPostersPart({ list, sarees, onChange }: { list: PosterEntry[]; sarees: FullSaree[]; onChange: (list: PosterEntry[]) => void }) {
  const [editing, setEditing] = useState<PosterEntry | "new" | null>(null);
  const { busy, problem, run } = useAction();
  if (editing) return <PosterForm key={editing === "new" ? "new" : editing.id} entry={editing === "new" ? undefined : editing} sarees={sarees} onClose={() => setEditing(null)} onSaved={(l) => (onChange(l), setEditing(null))} />;
  const change = (id: string, body: object) => run(async () => onChange((await api<{ posters: PosterEntry[] }>(`admin/posters/${id}`, { method: "PATCH", body })).posters));
  return (
    <>
      <p>A poster across the whole width, above everything else. While one is showing, it stands in for the big photo with price tags. These go on the website as soon as you save them.</p>
      {list.length < MOST_POSTERS && <button type="button" className={`${button.primary} justify-self-start`} onClick={() => setEditing("new")}>Add a poster</button>}
      {list.length > 0 && (
        <ul className="divide-y divide-sand-300">
          {list.map((p, i) => (
            <li key={p.id} className="flex gap-3 py-3">
              <span className="relative h-22 w-18 shrink-0 overflow-hidden rounded-md bg-ivory-200"><Image src={p.photo} alt="" fill sizes="72px" className="object-cover" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-snug font-bold">{p.title}</p>
                <p className="text-ink-soft">{[dayRange(p), p.place].filter(Boolean).join(", ")}</p>
                <p className={p.state === "showing" ? "font-semibold text-[#17603c]" : "text-ink-soft"}>{STATE[p.state]}{p.state === "waiting" && `: ${dayRange({ startsOn: p.showFrom, endsOn: p.showFrom })}`}</p>
                <div className="mt-2 flex flex-wrap items-start gap-2">
                  <button type="button" className={button.quiet} onClick={() => setEditing(p)}>Change</button>
                  {p.state !== "over" && <button type="button" className={button.quiet} disabled={busy} onClick={() => void change(p.id, { active: !p.active })}>{p.active ? "Switch off" : "Switch on"}</button>}
                  {i > 0 && <button type="button" className={button.quiet} disabled={busy} onClick={() => void change(p.id, { place_in_row: i })}>Move up</button>}
                  <ConfirmButton label="Delete" ask={`Delete “${p.title}”?`} yes="Delete" disabled={busy} onYes={() => void run(async () => onChange((await api<{ posters: PosterEntry[] }>(`admin/posters/${p.id}`, { method: "DELETE" })).posters))} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Problem>{problem}</Problem>
    </>
  );
}

const ratioOf = (src: string) =>
  new Promise<number>((done) => {
    const img = new window.Image();
    img.onload = () => done(img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0);
    img.onerror = () => done(0);
    img.src = src.startsWith("/site/") ? src.replace(/\.webp$/, "-480.webp") : `${src}?w=480`;
  });

function PosterForm({ entry, sarees, onClose, onSaved }: { entry?: PosterEntry; sarees: FullSaree[]; onClose: () => void; onSaved: (list: PosterEntry[]) => void }) {
  const [p, setP] = useState<Draft>(() => ({ ...NEW_POSTER, ...entry }));
  const [wide, setWide] = useState(false);
  const { busy, problem, run } = useAction();
  const set = (change: Partial<Draft>) => setP((x) => ({ ...x, ...change }));
  const text = (key: "title" | "line" | "highlight" | "place" | "timing" | "button" | "buttonLink" | "startsOn" | "endsOn" | "showFrom", label: string, max: number, hint?: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} hint={hint}>{(id) => <input id={id} value={p[key]} maxLength={max} autoComplete="off" onChange={(e) => set({ [key]: e.target.value })} className={input} {...more} />}</Field>
  );
  const finished = p.kind === "picture";
  const photo = (key: "photo" | "phonePhoto", label: string, hint: string) => (
    <div>
      <p className="field-label">{label}</p>
      <div className="grid items-end gap-3 sm:grid-cols-[auto_auto_minmax(0,1fr)]">
        {p[key] && <span className="relative h-24 w-20 overflow-hidden rounded-md bg-ivory-200"><Image src={p[key]} alt="" fill sizes="80px" className="object-cover" /></span>}
        <PhotoButton label={p[key] ? "Change" : "Upload"} onPhoto={(src) => set({ [key]: src })} />
        <Field label="Or a saree's photo">
          {(id) => <SareeSelect id={id} value="" none="Choose a saree" sarees={sarees} onPick={(slug) => { const s = sarees.find((x) => x.slug === slug)?.photos[0]; if (s) set({ [key]: s.src }); }} />}
        </Field>
      </div>
      <p className="mt-2 text-ink-soft">{hint} {key === "phonePhoto" && p.phonePhoto && <button type="button" className="font-semibold text-navy-800 underline underline-offset-4" onClick={() => set({ phonePhoto: "" })}>Use the same one</button>}</p>
    </div>
  );
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          if (!p.photo) throw new Error("Choose a picture first.");
          const { kind, photo: src, phonePhoto, title, line, highlight, place, timing, startsOn, endsOn, showFrom, button: label, buttonLink, side, focus } = p;
          const body = { kind, photo: src, phonePhoto, title, line, highlight, place, timing, startsOn, endsOn, showFrom, button: label, buttonLink, side, focus, ratio: await ratioOf(src), active: true };
          onSaved((await api<{ posters: PosterEntry[] }>(entry ? `admin/posters/${entry.id}` : "admin/posters", { method: entry ? "PATCH" : "POST", body })).posters);
        });
      }}
    >
      <h3 className="text-xl">{entry ? "Change the poster" : "New poster on top"}</h3>
      <div role="group" aria-label="What kind?" className="grid gap-2 sm:grid-cols-2">
        <button type="button" aria-pressed={!finished} className={choice(!finished)} onClick={() => set({ kind: "words" })}>Photo with our words on it</button>
        <button type="button" aria-pressed={finished} className={choice(finished)} onClick={() => set({ kind: "picture" })}>A finished poster</button>
      </div>
      {photo("photo", "Picture", finished ? "It is shown whole. A wide one fills the screen of a computer." : "A clear photo of the cloth works best. The words go on top of it.")}
      {p.photo && photo("phonePhoto", "Another picture for phones (optional)", "A tall picture fits phones better.")}
      {text("title", finished ? "What is it about?" : "Headline", 80, finished ? "People who can't see the poster hear this." : undefined, { required: true })}
      {!finished && (
        <>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            {text("highlight", "Small label (optional)", 30, "For example: Stall 22, or 10% off")}
            {text("line", "Small line (optional)", 160)}
            {text("place", "Place (optional)", 160)}
            {text("timing", "Timing (optional)", 80, "For example: 11 am to 8 pm")}
          </div>
          <div>
            <p className="field-label">Words stand on the</p>
            <div role="group" aria-label="Side" className="grid grid-cols-3 gap-2">{SIDES.map(([id, label]) => <button key={id} type="button" aria-pressed={p.side === id} className={choice(p.side === id)} onClick={() => set({ side: id })}>{label}</button>)}</div>
          </div>
          <Field label="Part of the photo to show on wide screens">{(id) => <input id={id} type="range" min={0} max={100} step={5} value={p.focus} onChange={(e) => set({ focus: Number(e.target.value) })} aria-valuetext={p.focus < 34 ? "Top" : p.focus > 66 ? "Bottom" : "Middle"} className="h-11 w-full accent-navy-800" />}</Field>
        </>
      )}
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {text("button", "Button", 30, finished ? "Not drawn on a finished poster: the whole poster opens the page." : undefined)}
        {text("buttonLink", "Opens", 500, "A page such as /shop, or a full https link.")}
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-3">
        {text("startsOn", "First day (optional)", 10, undefined, { type: "date" })}
        {text("endsOn", "Last day (optional)", 10, undefined, { type: "date" })}
        {text("showFrom", "Put it up on (optional)", 10, undefined, { type: "date" })}
      </div>
      <p className="-mt-2 text-ink-soft">First and last day are written on the poster. It leaves the site by itself after the last day.</p>
      {p.photo && p.title && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="field-label !mb-0">How it looks</p>
            <div role="group" aria-label="Screen" className="flex gap-2">
              <button type="button" aria-pressed={!wide} className={choice(!wide)} onClick={() => setWide(false)}>Phone</button>
              <button type="button" aria-pressed={wide} className={choice(wide)} onClick={() => setWide(true)}>Computer</button>
            </div>
          </div>
          <Look p={p} wide={wide} />
        </div>
      )}
      <Problem>{problem}</Problem>
      <div className="flex gap-2">
        <button className={`${button.primary} flex-1`} disabled={busy}>{busy ? "Saving…" : "Save and show it"}</button>
        <button type="button" className={button.quiet} onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

/** The real poster, drawn at the size of a phone or a computer and made smaller to fit. */
function Look({ p, wide }: { p: Draft; wide: boolean }) {
  const [w, h] = wide ? [1280, 620] : [390, 560];
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(300);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="overflow-hidden rounded-[10px] bg-ivory-200" style={{ height: (h * room) / w, maxWidth: wide ? undefined : 300 }} inert>
      <div style={{ width: w, transformOrigin: "0 0", transform: `scale(${room / w})`, "--tp": `${h}px`, "--pad": wide ? "52px" : "16px" } as React.CSSProperties}>
        <TopPosters posters={[{ ...p, id: "look", ratio: 0 }]} />
      </div>
    </div>
  );
}
