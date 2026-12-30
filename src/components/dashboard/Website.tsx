"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightIcon, CloseIcon, PlusIcon } from "@/components/ui/Icons";
import { Overlay } from "@/components/ui/Overlay";
import { SECTION_NAMES, homeWithDefaults, type HomeContent, type Section, type Stall } from "@/lib/home-content";
import { api, messageOf } from "@/lib/shop-api";
import { PICTURES, type PictureSlot } from "@/lib/site-content";
import { CLOTH, SareeSelect, Switch, type AdminReel, type AdminSite, type FullSaree, type InstagramStatus } from "./content-bits";
import { go } from "./Dashboard";
import { HomePhoto } from "./HomePhoto";
import { HomePreview, fabricsOf, isCustomers, type Part } from "./HomePreview";
import { Notices } from "./Notices";
import { PhotoButton } from "./PhotoButton";
import { TopPostersPart } from "./TopPostersPart";
import { Field, PageTitle, Problem, button, input, inr, useAction } from "./ui";

type Loaded = { site: AdminSite; sarees: FullSaree[]; reels: AdminReel[] };

/** Everything on the public site the team can change without a developer. */
export function Website() {
  const [data, setData] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    const reels = api<InstagramStatus>("admin/instagram").then((s) => s.reels, () => []);
    Promise.all([api<AdminSite>("admin/site"), api<FullSaree[]>("admin/sarees"), reels]).then(([site, sarees, r]) => setData({ site, sarees, reels: r }), (e) => setProblem(messageOf(e)));
  }, []);

  return (
    <div>
      <PageTitle title="Website" line="Change it here and see it on a customer&rsquo;s phone." />
      <Problem>{problem}</Problem>
      {data ? <Editor {...data} /> : !problem && <p className="py-10 text-center text-ink-soft" role="status">Opening…</p>}
    </div>
  );
}

/* ------------------------------------------------- the home page, as a draft */

/** Changes wait in this browser until "Put it live", so moving to Orders and back never loses them. */
const DRAFT = "saaj.home.draft.v1";
const same = (a: HomeContent, b: HomeContent) => JSON.stringify(a) === JSON.stringify(b);
function waitingDraft(live: HomeContent) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT) ?? "null") as HomeContent | null;
    return saved ? { ...live, ...saved } : live;
  } catch {
    return live;
  }
}
const quietly = (work: () => void) => {
  try {
    work();
  } catch {
    // A browser that keeps nothing: the draft then lives only on this page.
  }
};

function Editor({ site, sarees, reels: startReels }: Loaded) {
  const [live, setLive] = useState(() => homeWithDefaults(site.home));
  const [draft, setDraft] = useState(() => waitingDraft(homeWithDefaults(site.home)));
  const [notices, setNotices] = useState(site.notices);
  const [pictures, setPictures] = useState(site.pictures);
  const [posters, setPosters] = useState(site.posters);
  const [reels, setReels] = useState(startReels);
  const [part, setPart] = useState<Part | null>("hero");
  const [looking, setLooking] = useState(false);
  const [done, setDone] = useState(false);
  /** The draft that was refused: its message goes away with the next change. */
  const [refused, setRefused] = useState<HomeContent | null>(null);
  const { busy, problem, run } = useAction();
  const waiting = !same(draft, live);

  const set = useCallback((change: Partial<HomeContent>) => {
    setDraft((d) => ({ ...d, ...change }));
    setDone(false);
  }, []);

  useEffect(() => {
    quietly(() => (waiting ? sessionStorage.setItem(DRAFT, JSON.stringify(draft)) : sessionStorage.removeItem(DRAFT)));
    if (!waiting) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [draft, waiting]);

  const putLive = () =>
    run(async () => {
      setRefused(draft);
      const { home } = await api<AdminSite>("admin/site", { method: "PATCH", body: { home: draft } });
      const now = homeWithDefaults(home);
      setLive(now);
      setDraft(now);
      setDone(true);
    });

  const fabrics = useMemo(() => fabricsOf(sarees), [sarees]);
  const preview = <HomePreview home={homeWithDefaults(draft)} sarees={sarees} reels={reels} notices={notices} posters={posters} part={part} />;
  const move = (s: Section, by: number) => {
    const order = [...draft.order];
    const i = order.indexOf(s);
    order.splice(i + by, 0, ...order.splice(i, 1));
    set({ order });
  };
  const show = (s: Section, on: boolean) => set({ off: on ? draft.off.filter((x) => x !== s) : [...draft.off, s] });
  const text = (key: "freshTitle" | "reelsTitle" | "customersTitle" | "stallsTitle" | "aboutTitle", label = "Heading") => (
    <Field label={label}>{(id) => <input id={id} value={draft[key]} maxLength={50} onChange={(e) => set({ [key]: e.target.value })} className={input} />}</Field>
  );
  const toReels = (
    <button type="button" className={`${button.quiet} justify-self-start`} onClick={() => go({ tab: "instagram", view: "reels" })}>
      Choose from all reels
    </button>
  );

  const note: Record<Section, string> = {
    hero: `${draft.tags.length} ${draft.tags.length === 1 ? "price tag" : "price tags"}`,
    fabrics: `${fabrics.filter((f) => !draft.fabricsOff.includes(f.name)).length} shown`,
    fresh: draft.freshPicks.length ? `${draft.freshPicks.length} chosen by you` : "Newest first, by itself",
    prices: `${inr(draft.low)} and ${inr(draft.high)}`,
    reels: `${reels.filter((r) => r.saree && !r.hidden).length} reels`,
    customers: `${reels.filter(isCustomers).length} clips`,
    stalls: notices.some((n) => n.active && !n.over && n.inHome) ? "Next one is on top" : "No next stall yet",
    about: "",
  };
  const body: Record<Section, () => React.ReactNode> = {
    hero: () => <HomePhoto home={draft} live={live} sarees={sarees} set={set} />,
    fabrics: () => (
      <>
        <p>Fabrics come from your sarees by themselves. Here you choose the picture, or hide one.</p>
        {fabrics.length === 0 && <p className="text-ink-soft">No saree on the website has a fabric yet. Add it on the saree&rsquo;s own page.</p>}
        {fabrics.map((f) => {
          const on = !draft.fabricsOff.includes(f.name);
          const chosen = f.sarees.find((s) => s.slug === draft.fabricPictures[f.name]);
          return (
            <div key={f.name} className={`dh-tagrow !grid-cols-[54px_minmax(0,1fr)_auto] !items-end ${on ? "" : "opacity-60"}`}>
              <span className="relative h-16 w-13.5 overflow-hidden rounded-t-full rounded-b-md bg-ivory-200"><Image src={(chosen ?? f.sarees[0]).photos[0].src} alt="" fill sizes="54px" className={CLOTH} /></span>
              <Field label={`${f.name}, ${f.sarees.length} ${f.sarees.length === 1 ? "saree" : "sarees"}`}>
                {(id) => (
                  <SareeSelect id={id} value={chosen?.slug ?? ""} none="Chosen for you" sarees={f.sarees} onPick={(slug) => {
                    const rest = Object.fromEntries(Object.entries(draft.fabricPictures).filter(([name]) => name !== f.name));
                    set({ fabricPictures: slug ? { ...rest, [f.name]: slug } : rest });
                  }} />
                )}
              </Field>
              <Switch bare on={on} label={`Show ${f.name}`} onChange={(yes) => set({ fabricsOff: yes ? draft.fabricsOff.filter((x) => x !== f.name) : [...draft.fabricsOff, f.name] })} />
            </div>
          );
        })}
      </>
    ),
    fresh: () => <Fresh draft={draft} sarees={sarees} set={set} heading={text("freshTitle")} />,
    prices: () => (
      <>
        <p>Three boxes that open the shop at a price. The number of sarees in each counts itself, and the shop&rsquo;s price filter uses the same amounts.</p>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {([["low", "First box: under (₹)"], ["high", "Last box: above (₹)"]] as const).map(([k, label]) => (
            <Field key={k} label={label}>
              {(id) => <input id={id} inputMode="numeric" value={draft[k] || ""} maxLength={8} aria-invalid={!draft[k] || draft.high < draft.low} onChange={(e) => set({ [k]: Number(e.target.value.replace(/\D/g, "")) })} className={input} />}
            </Field>
          ))}
        </div>
        {(!draft.low || !draft.high || draft.high < draft.low) && <p className="field-error !mt-0">Write two amounts, the second one not lower than the first.</p>}
      </>
    ),
    reels: () => (
      <>
        {text("reelsTitle")}
        <p>Each of these reels sells one saree: its price and an Add button go under it. The heading waits for “Put it live”. The saree of a reel changes at once.</p>
        <ReelSarees reels={reels} sarees={sarees} onChange={setReels} />
        {toReels}
      </>
    ),
    customers: () => (
      <>
        {text("customersTitle")}
        <p>These are the reels placed under “Reviews” on the Instagram page.</p>
        {toReels}
      </>
    ),
    stalls: () => (
      <>
        {text("stallsTitle")}
        <div className="rounded-lg bg-ivory-100 p-4">
          <p><b>Your next stall</b> goes on top of this list by itself when you add it under “Next stall, popups and top line”.</p>
          <button type="button" className={`${button.quiet} mt-3`} onClick={() => setPart("notices")}>Add the next stall</button>
        </div>
        <Stalls list={draft.stalls} onChange={(stalls) => set({ stalls })} />
      </>
    ),
    about: () => (
      <>
        <div>
          <p className="field-label">Photo</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="relative h-28 w-24 overflow-hidden rounded-lg bg-ivory-200"><Image src={draft.aboutPhoto} alt="" fill sizes="96px" className="object-cover" /></span>
            <PhotoButton label="Change the photo" onPhoto={(src) => set({ aboutPhoto: src })} />
          </div>
        </div>
        {text("aboutTitle")}
        <Field label="Words">{(id) => <textarea id={id} rows={4} maxLength={500} value={draft.aboutText} onChange={(e) => set({ aboutText: e.target.value })} className={input} />}</Field>
      </>
    ),
  };

  const toggle = (p: Part) => setPart((now) => (now === p ? null : p));
  const head = (p: Part, name: string, about: string) => (
    <button type="button" className="dh-openp" aria-expanded={part === p} onClick={() => toggle(p)}>
      <PlusIcon size={18} />
      <b>{name}</b>
      <span>{about}</span>
    </button>
  );

  return (
    <>
      <div className={`dh-livebar ${waiting ? "sticky top-2 z-20 shadow-[0_8px_22px_rgb(16_35_63/0.18)]" : "dh-same"}`}>
        <p role="status">{waiting ? "Not on the website yet. Only you see these changes." : done ? "It's live. The website looks exactly like this now." : "The website looks exactly like this."}</p>
        <div className="dh-row flex items-center gap-2 max-sm:[&>button]:!px-3.5">
          <button type="button" className={`${button.quiet} min-[1100px]:!hidden`} onClick={() => setLooking(true)}>See it</button>
          {waiting && (
            <>
              <button type="button" className={button.primary} disabled={busy} onClick={() => void putLive()}>{busy ? "Putting it live…" : "Put it live"}</button>
              <button type="button" className={button.quiet} disabled={busy} onClick={() => setDraft(live)}>Undo all</button>
            </>
          )}
        </div>
        {problem && refused === draft && <div className="basis-full"><Problem>{problem}</Problem></div>}
      </div>

      <div className="dh-half dh-web max-[1099px]:!grid-cols-[minmax(0,1fr)]">
        <div className="dh-parts">
          <section className={`dh-part ${part === "posters" ? "dh-on" : ""}`}>
            <div className="dh-ptop">{head("posters", "Full-width posters on top", posters.some((p) => p.state === "showing") ? `${posters.filter((p) => p.state === "showing").length} showing, instead of the big photo` : "None showing")}</div>
            {part === "posters" && <div className="dh-pbody"><TopPostersPart list={posters} sarees={sarees} onChange={setPosters} /></div>}
          </section>
          {draft.order.map((s, i) => {
            const on = !draft.off.includes(s);
            return (
              <section key={s} className={`dh-part ${part === s ? "dh-on" : ""} ${on ? "" : "dh-offp"}`}>
                <div className="dh-ptop">
                  {head(s, SECTION_NAMES[s], note[s])}
                  <div className="dh-mv [&>button]:!size-11">
                    <button type="button" disabled={i === 0} onClick={() => move(s, -1)} aria-label={`Move ${SECTION_NAMES[s]} up`}><ArrowRightIcon size={18} className="-rotate-90" /></button>
                    <button type="button" disabled={i === draft.order.length - 1} onClick={() => move(s, 1)} aria-label={`Move ${SECTION_NAMES[s]} down`}><ArrowRightIcon size={18} className="rotate-90" /></button>
                  </div>
                  <Switch bare on={on} label={`Show ${SECTION_NAMES[s]}`} onChange={(yes) => show(s, yes)} />
                </div>
                {part === s && <div className="dh-pbody">{body[s]()}</div>}
              </section>
            );
          })}

          <h2 className="mt-5 text-xl">Saved at once</h2>
          <section className={`dh-part ${part === "notices" ? "dh-on" : ""}`}>
            <div className="dh-ptop">{head("notices", "Next stall, popups and top line", `${notices.filter((n) => n.active && !n.over).length} showing`)}</div>
            {part === "notices" && <div className="dh-pbody"><Notices list={notices} onChange={setNotices} /></div>}
          </section>
          <section className={`dh-part ${part === "pictures" ? "dh-on" : ""}`}>
            <div className="dh-ptop">{head("pictures", "Collection pictures", "")}</div>
            {part === "pictures" && <div className="dh-pbody"><Pictures pictures={pictures} onSaved={setPictures} /></div>}
          </section>
        </div>

        <aside className={`dh-live max-[1099px]:!hidden ${waiting ? "!top-24" : ""}`} aria-label="Preview">
          <p>On a customer&rsquo;s phone</p>
          {preview}
        </aside>
      </div>

      <Overlay open={looking} onClose={() => setLooking(false)} label="Preview" className="!max-w-md">
        <div className="px-4 pt-5 pb-6">
          <h2 className="mb-4 text-2xl">On a customer&rsquo;s phone</h2>
          {preview}
        </div>
      </Overlay>
    </>
  );
}

/* --------------------------------------------------------------------- parts */

const MOST_PICKS = 8;

function Fresh({ draft, sarees, set, heading }: { draft: HomeContent; sarees: FullSaree[]; set: (c: Partial<HomeContent>) => void; heading: React.ReactNode }) {
  const picks = draft.freshPicks;
  const shown = sarees.filter((s) => !s.hidden && s.photos.length);
  const put = (i: number, slug: string) => set({ freshPicks: picks.map((p, n) => (n === i ? slug : p)) });
  return (
    <>
      {heading}
      <Switch on={!picks.length} label="Show the newest sarees by themselves" disabled={!shown.length} onChange={(auto) => set({ freshPicks: auto ? [] : shown.slice(0, 4).map((s) => s.slug) })} />
      {picks.length > 0 && (
        <>
          <ul className="grid gap-3">
            {picks.map((slug, i) => {
              const s = sarees.find((x) => x.slug === slug);
              return (
                <li key={i} className="dh-tagrow !items-end">
                  <span className="relative h-14.5 w-11.5 overflow-hidden rounded-md bg-ivory-200">{s?.photos[0] && <Image src={s.photos[0].src} alt="" fill sizes="46px" className={CLOTH} />}</span>
                  <Field label={`Place ${i + 1}`}>{(id) => <SareeSelect id={id} value={slug} sarees={shown} onPick={(x) => put(i, x)} />}</Field>
                  <button type="button" className="dh-x" aria-label={`Remove place ${i + 1}`} onClick={() => set({ freshPicks: picks.filter((_, n) => n !== i) })}><CloseIcon size={20} /></button>
                </li>
              );
            })}
          </ul>
          {picks.length < MOST_PICKS && shown.some((s) => !picks.includes(s.slug)) && (
            <button type="button" className={`${button.quiet} justify-self-start`} onClick={() => set({ freshPicks: [...picks, shown.find((s) => !picks.includes(s.slug))!.slug] })}>
              Add a place
            </button>
          )}
        </>
      )}
    </>
  );
}

function ReelSarees({ reels, sarees, onChange }: { reels: AdminReel[]; sarees: FullSaree[]; onChange: (reels: AdminReel[]) => void }) {
  const { busy, problem, run } = useAction();
  const mine = reels.filter((r) => r.saree);
  if (!mine.length) return <p className="text-ink-soft">No reel shows a saree yet. Choose one from all reels.</p>;
  return (
    <>
      <ul className="grid gap-3">
        {mine.map((r) => (
          <li key={r.id} className="dh-tagrow !grid-cols-[46px_minmax(0,1fr)] !items-end">
            <span className="relative h-18 w-11.5 overflow-hidden rounded-md bg-ivory-200"><Image src={r.poster} alt="" fill sizes="46px" unoptimized loading="lazy" className="object-cover" /></span>
            <Field label={r.title}>
              {(id) => (
                <SareeSelect id={id} value={r.saree!} none="No saree" sarees={sarees} disabled={busy} onPick={(saree) => void run(async () => onChange((await api<InstagramStatus>(`admin/reels/${r.id}`, { method: "PATCH", body: { saree } })).reels))} />
              )}
            </Field>
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
    </>
  );
}

const MOST_STALLS = 12;
const STALL = { town: { label: "Town", max: 40 }, place: { label: "Place and table", max: 100 }, days: { label: "Days", max: 60 } } as const;

function Stalls({ list, onChange }: { list: Stall[]; onChange: (list: Stall[]) => void }) {
  const text = (i: number, k: keyof typeof STALL) => (
    <Field label={STALL[k].label}>{(id) => <input id={id} value={list[i][k]} maxLength={STALL[k].max} autoComplete="off" onChange={(e) => onChange(list.map((x, n) => (n === i ? { ...x, [k]: e.target.value } : x)))} className={input} />}</Field>
  );
  return (
    <div className="grid gap-4">
      <h3 className="text-lg">Stalls that are over</h3>
      {list.map((s, i) => (
        <fieldset key={i} className="grid items-end gap-x-2.5 gap-y-3 border-t border-sand-300 pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <legend className="sr-only">Stall {i + 1}</legend>
          {text(i, "town")}
          {text(i, "days")}
          <div className="col-span-full grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2.5">
            {text(i, "place")}
            <button type="button" className={`${button.danger} !min-h-13`} aria-label={`Remove the stall in ${s.town || "this row"}`} onClick={() => onChange(list.filter((_, n) => n !== i))}>Remove</button>
          </div>
        </fieldset>
      ))}
      {list.length < MOST_STALLS && (
        <button type="button" className={`${button.quiet} justify-self-start`} onClick={() => onChange([{ town: "", place: "", days: "" }, ...list])}>Add a stall</button>
      )}
    </div>
  );
}

const SLOTS: { slot: PictureSlot; name: string }[] = [
  { slot: "festive-edit", name: "Festive (wide)" },
  { slot: "everyday-elegance", name: "Everyday (wide)" },
  { slot: "zari-and-buti", name: "Zari and buti (tall)" },
  { slot: "embroidered", name: "Embroidered (tall)" },
  { slot: "new-arrivals", name: "New arrivals (tall)" },
  { slot: "ordering", name: "How ordering works" },
];

function Pictures({ pictures, onSaved }: { pictures: AdminSite["pictures"]; onSaved: (p: AdminSite["pictures"]) => void }) {
  const { problem, run } = useAction();
  const save = (slot: PictureSlot, src: string) => run(async () => onSaved((await api<AdminSite>("admin/site", { method: "PATCH", body: { pictures: { [slot]: src } } })).pictures));
  return (
    <>
      <p>The pictures of your collections. A new one goes on the website at once.</p>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {SLOTS.map(({ slot, name }) => (
          <li key={slot}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-ivory-200">
              <Image src={pictures[slot] ?? PICTURES[slot]} alt="" fill sizes="300px" className="object-cover" />
            </div>
            <p className="mt-2 mb-2 font-semibold">{name}</p>
            <PhotoButton label="Change" onPhoto={(src) => save(slot, src)} />
            {pictures[slot] && (
              <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => save(slot, "")}>
                Use the original
              </button>
            )}
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
    </>
  );
}
