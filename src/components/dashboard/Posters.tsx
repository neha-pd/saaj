"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { whatsappLink } from "@/lib/format";
import { LOOKS, SHAPES, drawPoster, posterFile, type Look, type PosterPlan, type Shape } from "@/lib/poster";
import { readEvent } from "@/lib/quick-event";
import { photoForm } from "@/lib/resize-photo";
import { api } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { dateRange } from "@/lib/site-content";
import { PhotoButton } from "./PhotoButton";
import type { Saree } from "./types";
import { CopyButton, Field, Panel, Problem, button, choice, input, useAction } from "./ui";

const KINDS = {
  event: { name: "Stall or event", title: "Meet SAAJ in person", line: "Handloom sarees, chosen with love", highlight: "Stall number", example: "Stall 70 at Krantivira Maidan, Ponda, 9 to 12 Jan, 11am to 8pm" },
  new: { name: "New sarees", title: "New sarees are here", line: "Come and see what just arrived", highlight: "Small label", example: "" },
  offer: { name: "Offer", title: "On every handloom saree", line: "", highlight: "The offer", example: "10% off till 14 Jan" },
} as const;
type Kind = keyof typeof KINDS;

/** On this computer the shop's own address would be useless in a QR code. */
const LOCAL = /localhost|127\.0\.0\.1/.test(site.url);
const CODES = {
  site: { name: "Our website", url: site.url, label: "Scan to see the sarees" },
  instagram: { name: "Instagram", url: site.instagram.url, label: "Scan to follow us" },
  whatsapp: { name: "WhatsApp", url: whatsappLink("Hello SAAJ!"), label: "Scan to chat with us" },
} as const;
type Code = keyof typeof CODES | "none";

const blank = (kind: Kind) => ({ title: KINDS[kind].title as string, line: KINDS[kind].line as string, highlight: "", place: "", timing: "", startsOn: "", endsOn: "" });
const ownPhoto = (src: string | null) => (src && /^\/(photos|site|ig|products)\/[\w./-]+$/.test(src) ? src : "");

export function Posters() {
  const params = useSearchParams();
  // A link from chat (make_poster) opens with everything filled in.
  const [kind, setKind] = useState<Kind>(() => (Object.keys(KINDS) as Kind[]).find((k) => k === params.get("kind")) ?? "event");
  const [words, setWords] = useState(() => {
    const start = blank(kind);
    if (!params.get("title")) return start;
    return Object.fromEntries(Object.keys(start).map((k) => [k, params.get(k)?.slice(0, 90) ?? ""])) as typeof start;
  });
  const [photo, setPhoto] = useState(() => ownPhoto(params.get("photo")));
  const [look, setLook] = useState<Look>(() => (ownPhoto(params.get("photo")) ? "photo" : kind === "event" ? "stall" : kind === "new" ? "zari" : "marigold"));
  const [shape, setShape] = useState<Shape>("post");
  const [code, setCode] = useState<Code>(LOCAL ? "instagram" : "site");
  const [quick, setQuick] = useState("");
  const [sarees, setSarees] = useState<Saree[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => void api<Saree[]>("admin/sarees").then(setSarees, () => {}), []);

  const plan: PosterPlan = useMemo(
    () => ({
      look, shape, photo, big: kind === "offer",
      words: { title: words.title.trim(), line: words.line.trim(), highlight: words.highlight.trim(), dates: dateRange(words), timing: words.timing.trim(), place: words.place.trim() },
      qr: code === "none" ? null : CODES[code],
    }),
    [look, shape, photo, kind, words, code],
  );
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      if (!canvas.current) return;
      drawPoster(canvas.current, plan, () => live).then(
        () => live && setProblem(null),
        () => live && setProblem("That photo couldn't be opened. Choose another one."),
      );
    }, 60);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [plan]);

  const set = (change: Partial<typeof words>) => setWords((w) => ({ ...w, ...change }));
  const pick = (to: Kind) => {
    // Words nobody touched follow the kind; words the person wrote stay.
    set({ ...(words.title === KINDS[kind].title && { title: KINDS[to].title }), ...(words.line === KINDS[kind].line && { line: KINDS[to].line }) });
    if (look !== "photo") setLook(to === "event" ? "stall" : to === "new" ? "zari" : "marigold");
    setKind(to);
  };
  const text = (key: keyof typeof words, label: string, max: number, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>{(id) => <input id={id} value={words[key]} maxLength={max} onChange={(e) => set({ [key]: e.target.value })} className={input} {...more} />}</Field>
  );
  const { w, h } = SHAPES.find((s) => s.id === shape)!;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl">Posters</h1>
      <p className="mt-1 text-ink-soft">For stalls, new sarees and offers. Download it, share it, or put it on the website.</p>

      <div className="mt-5 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-4">
          <div role="group" aria-label="What is it for?" className="grid grid-cols-3 gap-2">
            {(Object.keys(KINDS) as Kind[]).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)} className={choice(kind === k)}>
                {KINDS[k].name}
              </button>
            ))}
          </div>
          {KINDS[kind].example && (
            <form
              className="rounded-2xl bg-navy-800 p-4 text-white sm:p-5"
              onSubmit={(e) => {
                e.preventDefault();
                const { place = "", timing = "", startsOn = "", endsOn = "", highlight = "" } = readEvent(quick);
                set({ place, timing, startsOn, endsOn, highlight });
              }}
            >
              <label htmlFor="quick" className="block text-lg">Say it in one line</label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input id="quick" value={quick} onChange={(e) => setQuick(e.target.value)} placeholder={KINDS[kind].example} maxLength={240} required className={`${input} flex-1`} />
                <button className={`${button.quiet} !border-white`}>Fill it in</button>
              </div>
            </form>
          )}
        </div>

        <div className="space-y-3 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div role="group" aria-label="Size" className="grid grid-cols-4 gap-1.5">
            {SHAPES.map((s) => (
              <button key={s.id} type="button" aria-pressed={shape === s.id} onClick={() => setShape(s.id)} className={`${choice(shape === s.id)} !px-1 text-[0.85rem] leading-tight`}>
                {s.name}
              </button>
            ))}
          </div>
          <div className="grid place-items-center rounded-2xl bg-ivory-200 p-3">
            <canvas ref={canvas} role="img" aria-label={`Poster: ${Object.values(plan.words).filter(Boolean).join(". ")}`} width={w} height={h} className="h-auto max-h-[min(62dvh,34rem)] w-auto max-w-full rounded-lg" />
          </div>
          <Problem>{problem}</Problem>
          <Actions plan={plan} words={words} kind={kind} code={code} />
        </div>

        <div className="space-y-4">
          <Panel title="Words">
            <div className="space-y-3">
              {text("title", "Headline", 60)}
              {text("line", "Small line under it", 90)}
              <div className="grid gap-3 sm:grid-cols-2">
                {text("highlight", KINDS[kind].highlight, 24, { placeholder: kind === "offer" ? "10% off" : kind === "event" ? "Stall 70" : "Just in" })}
                {text("timing", "Timing", 50, { placeholder: "11 am to 8 pm" })}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {text("startsOn", "First day", 10, { type: "date" })}
                {text("endsOn", "Last day", 10, { type: "date", min: words.startsOn || undefined })}
              </div>
              {text("place", "Place", 90, { placeholder: "Krantivira Maidan, Ponda" })}
            </div>
          </Panel>
          <Panel title="Picture">
            <div className="grid grid-cols-4 gap-2">
              {LOOKS.map((l) => (
                <button key={l.id} type="button" aria-pressed={look === l.id} disabled={l.id === "photo" && !photo} onClick={() => setLook(l.id)} className="group text-[0.9rem] text-navy-800 disabled:text-ink-soft">
                  <span className={`relative mb-1 grid aspect-[3/4] place-items-center overflow-hidden rounded-xl bg-ivory-200 p-1 outline-2 outline-offset-2 ${look === l.id ? "outline-rose-600" : "outline-transparent"}`}>
                    {(l.src || photo) ? <Image src={l.src || photo} alt="" fill sizes="140px" className="object-cover" /> : "Choose below"}
                  </span>
                  {l.name}
                </button>
              ))}
            </div>
            <p className="mt-4 mb-2 text-ink-soft">Or use a saree&rsquo;s photo:</p>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {sarees.flatMap((s) => s.photos.slice(0, 2).map((p) => ({ src: p.src, name: s.name }))).map((p) => (
                <button key={p.src} type="button" aria-label={p.name} aria-pressed={photo === p.src} onClick={() => (setPhoto(p.src), setLook("photo"))} className={`relative h-24 w-18 shrink-0 overflow-hidden rounded-lg border-2 bg-ivory-200 ${photo === p.src && look === "photo" ? "border-rose-600" : "border-transparent"}`}>
                  <Image src={p.src} alt="" fill sizes="72px" className="object-cover" />
                </button>
              ))}
            </div>
            <div className="mt-2">
              <PhotoButton label="Upload a photo" onPhoto={(src) => (setPhoto(src), setLook("photo"))} />
            </div>
          </Panel>
          <Panel title="QR code opens">
            <div role="group" aria-label="QR code opens" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([...Object.entries(CODES).map(([id, c]) => [id, c.name]), ["none", "No code"]] as [Code, string][]).map(([id, name]) => (
                <button key={id} type="button" aria-pressed={code === id} disabled={id === "site" && LOCAL} onClick={() => setCode(id)} className={choice(code === id)}>
                  {name}
                </button>
              ))}
            </div>
            {LOCAL && <p className="mt-2 text-sm text-ink-soft">“Our website” works once the shop is online.</p>}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Actions({ plan, words, kind, code }: { plan: PosterPlan; words: ReturnType<typeof blank>; kind: Kind; code: Code }) {
  const { busy, problem, run } = useAction();
  const [where, setWhere] = useState({ inPopup: true, inHome: true, inBar: true });
  const [putting, setPutting] = useState(false);
  const [done, setDone] = useState<PosterPlan | null>(null);
  // The dashboard only ever draws in the browser, so this can be asked straight away.
  const [canShare] = useState(() => navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] }) ?? false);
  /** Drawn again on its own canvas, so what is saved never depends on what is on screen. */
  const make = async (shape: Shape = plan.shape) => {
    const c = document.createElement("canvas");
    await drawPoster(c, { ...plan, shape });
    return posterFile(c, `saaj-${plan.words.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "poster"}-${shape}.jpg`);
  };
  const { title, line, highlight, dates, timing, place } = plan.words;
  const caption = [[highlight, title].filter(Boolean).join(kind === "offer" ? " " : ": "), line, "", dates && `When: ${[dates, timing].filter(Boolean).join(", ")}`, place && `Where: ${place}`, "", `Order or ask on WhatsApp: ${site.phoneDisplay}`, code === "site" && site.url, "#saaj #handloomsaree #goa"]
    .filter((x) => x !== false && x !== undefined)
    .join("\n").replace(/\n{3,}/g, "\n\n");

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`${button.primary} ${canShare ? "" : "col-span-2"}`}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const file = await make();
              const url = URL.createObjectURL(file);
              Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
              setTimeout(() => URL.revokeObjectURL(url), 4000);
            })
          }
        >
          Download
        </button>
        {canShare && (
          <button
            type="button"
            className={button.whatsapp}
            disabled={busy}
            onClick={() =>
              run(async () => {
                const files = [await make()];
                await navigator.share({ files }).catch((e: Error) => {
                  if (e.name !== "AbortError") throw new Error("Sharing didn't open. Download the poster and share it from your photos.");
                });
              })
            }
          >
            Share
          </button>
        )}
        <CopyButton text={caption} label="Copy words to post" />
        <button type="button" className={button.quiet} aria-expanded={putting} onClick={() => setPutting((p) => !p)}>
          Put on website
        </button>
      </div>
      {putting && (
        <form
          className="space-y-3 rounded-2xl border border-sand-300 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const file = await make("post");
              const { src } = await api<{ src: string }>("admin/site-photos", { form: await photoForm(file, title) });
              await api("admin/notices", {
                body: {
                  title: (kind === "offer" ? [highlight, title].filter(Boolean).join(" ") : title) || "SAAJ", message: line, place: [kind === "event" && highlight, place].filter(Boolean).join(", "), timing, startsOn: words.startsOn, endsOn: words.endsOn, photo: src, isPoster: true, active: true, ...where,
                  ...(kind === "event" ? (place ? { buttonLabel: "Get directions", buttonLink: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` } : {}) : { buttonLabel: "Shop sarees", buttonLink: "/shop" }),
                },
              });
              setDone(plan);
            });
          }}
        >
          <fieldset>
            <legend className="mb-1 text-navy-800">Where it shows</legend>
            {([["inPopup", "Popup, once per visitor"], ["inHome", "Home page"], ["inBar", "Top bar"]] as const).map(([k, label]) => (
              <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={where[k]} onChange={(e) => setWhere((x) => ({ ...x, [k]: e.target.checked }))} className="size-5 accent-navy-800" />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="text-sm text-ink-soft">{words.endsOn || words.startsOn ? "It leaves the site by itself after the last day." : "Without dates it stays until you switch it off in Website."}</p>
          {done === plan ? (
            <p role="status" className="text-[#17603c]">It&rsquo;s on the website now. Change or remove it in Website.</p>
          ) : (
            <button className={`${button.primary} w-full`} disabled={busy || !(where.inPopup || where.inHome || where.inBar)}>
              {busy ? "Putting it up…" : "Put it up now"}
            </button>
          )}
        </form>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}
