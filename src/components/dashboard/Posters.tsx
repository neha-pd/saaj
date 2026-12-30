"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CODES, GROUNDS, LOOKS, SHAPES, START, drawPoster, groundOf, onColour, posterFile, type Code, type Ground, type Kind, type Look, type PosterPlan, type Shape } from "@/lib/poster";
import { readEvent } from "@/lib/quick-event";
import { photoForm } from "@/lib/resize-photo";
import { api } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { dateRange } from "@/lib/site-content";
import { NEW_POSTER } from "@/lib/top-posters";
import { PhotoButton } from "./PhotoButton";
import type { Saree } from "./types";
import { CopyButton, Field, PageTitle, Panel, Problem, button, choice, input, useAction } from "./ui";

const KINDS = {
  event: { name: "Stall or event", title: "Meet SAAJ in person", line: "Handloom sarees, chosen with love", highlight: "Stall number", example: "Stall 70 at Krantivira Maidan, Ponda, 9 to 12 Jan, 11am to 8pm" },
  new: { name: "New sarees", title: "New sarees are here", line: "Come and see what just arrived", highlight: "Small label", example: "" },
  offer: { name: "Offer", title: "On every handloom saree", line: "", highlight: "The offer", example: "10% off till 14 Jan" },
} as const satisfies Record<Kind, unknown>;
/** So many saree photos in the row; search finds the others. */
const FEW = 12;

/** On this computer the shop's own address would be useless in a QR code. */
const LOCAL = /localhost|127\.0\.0\.1/.test(site.url);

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
  const [look, setLook] = useState<Look>(() => (ownPhoto(params.get("photo")) ? "photo" : START[kind]));
  const [ground, setGround] = useState<Ground>(() => groundOf(look));
  const [shape, setShape] = useState<Shape>("post");
  const [code, setCode] = useState<Code>(LOCAL ? "instagram" : "site");
  const [quick, setQuick] = useState("");
  const [sarees, setSarees] = useState<Saree[]>([]);
  const [find, setFind] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => void api<Saree[]>("admin/sarees").then(setSarees, () => {}), []);

  const plan: PosterPlan = useMemo(
    () => ({
      look, ground, shape, photo, big: kind === "offer",
      words: { title: words.title.trim(), line: words.line.trim(), highlight: words.highlight.trim(), dates: dateRange(words), timing: words.timing.trim(), place: words.place.trim() },
      qr: code === "none" ? null : CODES[code],
    }),
    [look, ground, shape, photo, kind, words, code],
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
  const take = (to: Look) => {
    setLook(to);
    if (to !== "photo") setGround(groundOf(to));
  };
  const pick = (to: Kind) => {
    // Words nobody touched follow the kind; words the person wrote stay.
    set({ ...(words.title === KINDS[kind].title && { title: KINDS[to].title }), ...(words.line === KINDS[kind].line && { line: KINDS[to].line }) });
    if (look !== "photo") take(START[to]);
    setKind(to);
  };
  const text = (key: keyof typeof words, label: string, max: number, hint?: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} hint={hint}>{(id) => <input id={id} value={words[key]} maxLength={max} autoComplete="off" onChange={(e) => set({ [key]: e.target.value })} className={input} {...more} />}</Field>
  );
  const { w, h } = SHAPES.find((s) => s.id === shape)!;
  const asked = find.toLowerCase().split(/\s+/).filter(Boolean);
  const photos = sarees
    .filter((s) => asked.every((q) => [s.name, s.fabric].join(" ").toLowerCase().includes(q)))
    .flatMap((s) => s.photos.slice(0, 2).map((p) => ({ src: p.src, name: s.name })))
    .slice(0, FEW * 2);

  return (
    <div>
      <PageTitle title="Posters" line="For stalls, new sarees and offers. Download it, share it, or put it on the website.">
        <div role="group" aria-label="What is it for?" className="flex flex-wrap gap-2">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)} className={choice(kind === k)}>
              {KINDS[k].name}
            </button>
          ))}
        </div>
      </PageTitle>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-x-6">
        {KINDS[kind].example && (
          <form
            className="rounded-xl bg-navy-800 p-5 text-white"
            onSubmit={(e) => {
              e.preventDefault();
              const { place = "", timing = "", startsOn = "", endsOn = "", highlight = "" } = readEvent(quick);
              set({ place, timing, startsOn, endsOn, highlight });
            }}
          >
            <label htmlFor="quick" className="mb-1.5 block text-lg font-semibold">Say it in one line</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input id="quick" value={quick} onChange={(e) => setQuick(e.target.value)} aria-describedby="quick-hint" maxLength={240} required autoComplete="off" className={`${input} flex-1`} />
              <button className={`${button.quiet} !min-h-13 !border-white`}>Fill it in</button>
            </div>
            <p id="quick-hint" className="mt-2 text-white/80">For example: {KINDS[kind].example}</p>
          </form>
        )}

        <div className="space-y-3 lg:sticky lg:top-5 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <div role="group" aria-label="Size" className="grid grid-cols-4 gap-1.5">
            {SHAPES.map((s) => (
              <button key={s.id} type="button" aria-pressed={shape === s.id} onClick={() => setShape(s.id)} className={`${choice(shape === s.id)} !px-1 !text-[0.9rem] leading-tight`}>
                {s.name}
              </button>
            ))}
          </div>
          <canvas ref={canvas} role="img" aria-label={`Poster: ${Object.values(plan.words).filter(Boolean).join(". ")}`} width={w} height={h} className="mx-auto h-auto max-h-[min(66dvh,37rem)] w-auto max-w-full rounded-lg shadow-[0_20px_44px_rgb(16_35_63/0.18)]" />
          <Problem>{problem}</Problem>
          <Actions plan={plan} words={words} kind={kind} code={code} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:col-start-1">
          <Panel title="Words">
            <div className="grid gap-4">
              {text("title", "Headline", 60)}
              {text("line", "Small line under it", 90)}
              <div className="grid gap-4 sm:grid-cols-2">
                {text("highlight", KINDS[kind].highlight, 24, `For example: ${kind === "offer" ? "10% off" : kind === "event" ? "Stall 70" : "Just in"}`)}
                {text("timing", "Timing", 50, "For example: 11 am to 8 pm")}
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-4">
                {text("startsOn", "First day", 10, undefined, { type: "date" })}
                {text("endsOn", "Last day", 10, undefined, { type: "date", min: words.startsOn || undefined })}
              </div>
              {text("place", "Place", 90, "For example: Krantivira Maidan, Ponda")}
            </div>
          </Panel>
          <Panel title="Picture">
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {LOOKS.map((l) => (
                <li key={l.id}>
                  <button type="button" aria-pressed={look === l.id} onClick={() => take(l.id)} className="w-full text-center font-semibold text-navy-800">
                    <span className={`relative mb-1.5 block aspect-[3/4] overflow-hidden rounded-lg outline-3 outline-offset-2 ${look === l.id ? "outline-rose-600" : "outline-transparent"}`} style={{ background: GROUNDS.find((g) => g.id === l.ground)?.colour }}>
                      <Image src={l.src} alt="" fill sizes="140px" className={l.ground ? "object-contain object-bottom p-1 pb-0" : "object-cover"} />
                    </span>
                    {l.name}
                  </button>
                </li>
              ))}
            </ul>
            {onColour(look) && (
              <>
                <h3 className="mt-5 mb-2.5 text-lg">Colour behind it</h3>
                <div className="dh-dots flex-wrap">
                  {GROUNDS.map((g) => (
                    <button key={g.id} type="button" aria-pressed={ground === g.id} aria-label={g.name} title={g.name} onClick={() => setGround(g.id)} style={{ "--b": g.colour } as CSSProperties} />
                  ))}
                </div>
              </>
            )}
            <h3 className="mt-6 mb-2.5 text-lg">Or a photo of your own</h3>
            {sarees.length > FEW && (
              <div className="mb-3 max-w-md">
                <Field label="Find a saree">{(id) => <input id={id} type="search" value={find} onChange={(e) => setFind(e.target.value)} className={input} />}</Field>
              </div>
            )}
            <div className="dh-pick">
              {photo && !photos.some((p) => p.src === photo) && <Thumb src={photo} name="The photo you chose" on={look === "photo"} onPick={() => take("photo")} />}
              {photos.map((p) => (
                <Thumb key={p.src} src={p.src} name={p.name} on={look === "photo" && photo === p.src} onPick={() => (setPhoto(p.src), take("photo"))} />
              ))}
            </div>
            {find && photos.length === 0 && <p className="mb-3 text-ink-soft">Nothing matches “{find}”.</p>}
            <div className="mt-3">
              <PhotoButton label="Upload a photo" onPhoto={(src) => (setPhoto(src), take("photo"))} />
            </div>
          </Panel>
          <Panel title="QR code opens">
            <div role="group" aria-label="QR code opens" className="flex flex-wrap gap-2">
              {([...Object.entries(CODES).map(([id, c]) => [id, c.name]), ["none", "No code"]] as [Code, string][]).map(([id, name]) => (
                <button key={id} type="button" aria-pressed={code === id} disabled={id === "site" && LOCAL} onClick={() => setCode(id)} className={choice(code === id)}>
                  {name}
                </button>
              ))}
            </div>
            {LOCAL && <p className="mt-2 text-ink-soft">“Our website” works once the shop is online.</p>}
          </Panel>
        </div>
      </div>
    </div>
  );
}

const directions = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

const Thumb = ({ src, name, on, onPick }: { src: string; name: string; on: boolean; onPick: () => void }) => (
  <button type="button" aria-label={name} aria-pressed={on} onClick={onPick} className="relative bg-ivory-200">
    <Image src={src} alt="" fill sizes="86px" />
  </button>
);

function Actions({ plan, words, kind, code }: { plan: PosterPlan; words: ReturnType<typeof blank>; kind: Kind; code: Code }) {
  const { busy, problem, run } = useAction();
  const [where, setWhere] = useState({ onTop: false, inPopup: true, inHome: true, inBar: true });
  const [putting, setPutting] = useState(false);
  const [done, setDone] = useState<PosterPlan | null>(null);
  // The dashboard only ever draws in the browser, so this can be asked straight away.
  const [canShare] = useState(() => navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] }) ?? false);
  /** Drawn again on its own canvas, so what is saved never depends on what is on screen. */
  const make = async (shape: Shape = plan.shape, popup = false) => {
    const c = document.createElement("canvas");
    await drawPoster(c, { ...plan, shape, popup });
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
          className="space-y-3 rounded-xl bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { onTop, ...places } = where;
              // On top, the website writes the words itself, over the poster's picture, so they fit a phone and a wide screen.
              if (onTop) {
                await api("admin/posters", {
                  body: {
                    ...NEW_POSTER, photo: plan.look === "photo" && plan.photo ? plan.photo : LOOKS.find((l) => l.id === plan.look)!.src, highlight, title: title || "SAAJ", line, place, timing, startsOn: words.startsOn, endsOn: words.endsOn,
                    ...(kind === "event" && place ? { button: "Get directions", buttonLink: directions(place) } : {}),
                  },
                });
              }
              if (!places.inPopup && !places.inHome && !places.inBar) return setDone(plan);
              const file = await make("post", true);
              const { src } = await api<{ src: string }>("admin/site-photos", { form: await photoForm(file, title) });
              await api("admin/notices", {
                body: {
                  title: (kind === "offer" ? [highlight, title].filter(Boolean).join(" ") : title) || "SAAJ", message: line, place: [kind === "event" && highlight, place].filter(Boolean).join(", "), timing, startsOn: words.startsOn, endsOn: words.endsOn, photo: src, isPoster: true, active: true, ...places,
                  ...(kind === "event" ? (place ? { buttonLabel: "Get directions", buttonLink: directions(place) } : {}) : { buttonLabel: "Shop sarees", buttonLink: "/shop" }),
                },
              });
              setDone(plan);
            });
          }}
        >
          <fieldset>
            <legend className="mb-1 font-semibold text-navy-800">Where it shows</legend>
            {([["onTop", "Top of the home page, full width"], ["inPopup", "Popup, once per visitor"], ["inHome", "Home page"], ["inBar", "Top bar"]] as const).map(([k, label]) => (
              <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={where[k]} onChange={(e) => setWhere((x) => ({ ...x, [k]: e.target.checked }))} className="size-5 accent-navy-800" />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="text-ink-soft">{words.endsOn || words.startsOn ? "It leaves the site by itself after the last day." : "Without dates it stays until you switch it off in Website."}</p>
          {done === plan ? (
            <p role="status" className="font-semibold text-[#17603c]">It&rsquo;s on the website now. Change or remove it in Website.</p>
          ) : (
            <button className={`${button.primary} w-full`} disabled={busy || !Object.values(where).some(Boolean)}>
              {busy ? "Putting it up…" : "Put it up now"}
            </button>
          )}
        </form>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}
