"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { BLANK_SLIDE, HERO, PICTURES, dateRange, slidesToShow, withDefaults, type HeroContent, type Notice, type PictureSlot, type SiteContent } from "@/lib/site-content";
import { go } from "./Dashboard";
import { InstagramPanel } from "./InstagramPanel";
import { PhotoButton } from "./PhotoButton";
import { ConfirmButton, Field, Panel, Problem, button, choice, input, useAction } from "./ui";

type Entry = Notice & { active: boolean; over: boolean };
type Site = Omit<SiteContent, "notices"> & { notices: Entry[] };

/** Everything on the public site the team can change without a developer. */
export function Website({ isOwner }: { isOwner: boolean }) {
  const [site, setSite] = useState<Site | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => void api<Site>("admin/site").then(setSite, (e) => setProblem(messageOf(e))), []);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-3xl">Website</h1>
        <p className="mt-1 text-ink-soft">Changes show on the site as soon as you save.</p>
        <div className="mt-3 flex gap-2 lg:hidden">
          <button type="button" className={button.quiet} onClick={() => go({ tab: "visitors" })}>Visitors</button>
          <button type="button" className={button.quiet} onClick={() => go({ tab: "posters" })}>Posters</button>
        </div>
      </div>
      <Problem>{problem}</Problem>
      {site ? (
        <>
          <Notices list={site.notices} onChange={(notices) => setSite({ ...site, notices })} />
          <Slides slides={site.slides} onSaved={(s) => setSite({ ...site, ...s })} />
          <Pictures pictures={site.pictures} onSaved={(s) => setSite({ ...site, ...s })} />
          <InstagramPanel isOwner={isOwner} />
        </>
      ) : (
        !problem && <p className="py-10 text-center text-ink-soft" role="status">Opening…</p>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- first screen */

const MOST = 6;

/** The slides at the top of the home page: pick one, change it, put them in order. */
function Slides({ slides, onSaved }: { slides: HeroContent[]; onSaved: (s: Pick<Site, "slides" | "pictures">) => void }) {
  const [draft, setDraft] = useState(() => slidesToShow(slides));
  const [at, setAt] = useState(0);
  const [saved, setSaved] = useState(true);
  const { busy, problem, run } = useAction();
  const slide = draft[Math.min(at, draft.length - 1)];
  const shown = withDefaults(slide);
  const change = (next: HeroContent[], to = at) => {
    setDraft(next);
    setAt(to);
    setSaved(false);
  };
  const set = (part: Partial<HeroContent>) => change(draft.map((s, i) => (i === at ? { ...s, ...part } : s)));
  const move = (by: number) => {
    const next = [...draft];
    next.splice(at + by, 0, ...next.splice(at, 1));
    change(next, at + by);
  };
  const save = (list: HeroContent[]) =>
    run(async () => {
      const s = await api<Site>("admin/site", { method: "PATCH", body: { slides: list } });
      onSaved(s);
      setDraft(slidesToShow(s.slides));
      setAt((n) => Math.min(n, slidesToShow(s.slides).length - 1));
      setSaved(true);
    });
  const words = (key: "title" | "accent" | "text" | "button" | "buttonLink", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => <input id={id} value={slide[key]} placeholder={HERO[key]} maxLength={key === "text" ? 160 : key === "buttonLink" ? 500 : 60} onChange={(e) => set({ [key]: e.target.value })} className={input} />}
    </Field>
  );

  return (
    <Panel title="First screen slides">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Slides">
        {draft.map((s, i) => (
          <button key={i} type="button" aria-pressed={i === at} aria-label={`Slide ${i + 1}: ${s.title} ${s.accent}`} onClick={() => setAt(i)} className={`relative h-24 w-16 overflow-hidden rounded-xl bg-navy-800 outline-2 outline-offset-2 ${i === at ? "outline-rose-600" : "outline-transparent"}`}>
            <Image src={withDefaults(s).photoPhone} alt="" fill sizes="64px" className="object-cover object-top" />
            <span className="absolute bottom-1 left-1 grid size-6 place-items-center rounded-full bg-white text-sm text-navy-800">{i + 1}</span>
          </button>
        ))}
        {draft.length < MOST && (
          <button type="button" onClick={() => change([...draft, { ...HERO, title: "New sarees,", accent: "just in", text: "Fresh from the loom, one piece of each." }], draft.length)} className="h-24 w-16 rounded-xl border border-dashed border-navy-800/40 text-[0.95rem] text-navy-800 hover:border-navy-800">
            Add
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-[2fr_5fr] items-start gap-3 sm:gap-4">
        {[
          { src: shown.photoPhone, box: "aspect-[9/15]", at: "object-top", place: "justify-between", size: "text-[10.6cqw]", small: "text-[4.1cqw]", note: "Phone" },
          { src: shown.photoComputer, box: "aspect-[16/9]", at: "object-[70%_35%]", place: "justify-center gap-[2cqw]", size: "text-[5.4cqw]", small: "text-[1.7cqw]", note: "Computer" },
        ].map((v) => (
          <figure key={v.note}>
            <div className={`relative flex flex-col overflow-hidden rounded-xl bg-navy-800 p-[6%] [container-type:inline-size] ${v.box} ${v.place} ${shown.words === "dark" ? "text-navy-800" : "text-white"}`}>
              <Image src={v.src} alt="" fill sizes="600px" className={`object-cover ${v.at}`} />
              <div className="relative">
                <p className={`font-display leading-[1.05] ${v.size}`}>
                  {shown.title} <em className={`block ${shown.words === "dark" ? "text-rose-600" : "text-rose-200"}`}>{shown.accent}</em>
                </p>
                <p className={`mt-[1.5cqw] max-w-[80%] leading-tight ${v.small}`}>{shown.text}</p>
              </div>
              <span className={`relative self-start rounded-full px-[1em] py-[0.45em] font-medium ${v.small} ${shown.words === "dark" ? "bg-rose-600 text-white" : "bg-white text-navy-800"}`}>{shown.button}</span>
            </div>
            <figcaption className="mt-1 text-sm text-ink-soft">{v.note}</figcaption>
          </figure>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <PhotoButton key={`p${at}`} label="Change phone photo" onPhoto={(src) => set({ photoPhone: src })} />
        <PhotoButton key={`c${at}`} label="Change computer photo" onPhoto={(src) => set({ photoComputer: src })} />
      </div>
      <p className="mt-2 text-sm text-ink-soft">Phone: a tall photo with the top third plain, where the words sit. Computer: a wide photo with the saree on the right and the left half plain.</p>

      <form
        className="mt-4 space-y-3 border-t border-sand-300/70 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save(draft);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {words("title", "Headline, first line")}
          {words("accent", "Headline, second line")}
        </div>
        {words("text", "Small line under it")}
        <div className="grid gap-3 sm:grid-cols-2">
          {words("button", "Button")}
          {words("buttonLink", "Button opens", "A page such as /shop, or a full https link.")}
        </div>
        <div role="group" aria-label="Colour of the words" className="grid grid-cols-2 gap-2">
          {([["light", "White words, dark photo"], ["dark", "Navy words, light photo"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={slide.words === value} onClick={() => set({ words: value })} className={choice(slide.words === value)}>
              {label}
            </button>
          ))}
        </div>
        {draft.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {at > 0 && <button type="button" className={button.quiet} onClick={() => move(-1)}>Move earlier</button>}
            {at < draft.length - 1 && <button type="button" className={button.quiet} onClick={() => move(1)}>Move later</button>}
            <button type="button" className={button.danger} onClick={() => change(draft.filter((_, i) => i !== at), Math.max(0, at - 1))}>Remove this slide</button>
          </div>
        )}
        <Problem>{problem}</Problem>
        <div className="flex flex-wrap items-start gap-2 border-t border-sand-300/70 pt-4">
          <button className={button.primary} disabled={busy || saved}>
            {busy ? "Saving…" : saved ? "Saved" : "Save slides"}
          </button>
          <ConfirmButton label="Use the originals" ask="Replace your slides with SAAJ's three original ones?" yes="Replace them" disabled={busy} onYes={() => void save([BLANK_SLIDE])} />
        </div>
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------------- pictures */

const SLOTS: { slot: PictureSlot; name: string }[] = [
  { slot: "festive-edit", name: "Festive (wide)" },
  { slot: "everyday-elegance", name: "Everyday (wide)" },
  { slot: "zari-and-buti", name: "Zari and buti (tall)" },
  { slot: "embroidered", name: "Embroidered (tall)" },
  { slot: "new-arrivals", name: "New arrivals (tall)" },
  { slot: "ordering", name: "How ordering works" },
];

function Pictures({ pictures, onSaved }: { pictures: Site["pictures"]; onSaved: (s: Pick<Site, "slides" | "pictures">) => void }) {
  const { problem, run } = useAction();
  const save = (slot: PictureSlot, src: string) => run(async () => onSaved(await api<Site>("admin/site", { method: "PATCH", body: { pictures: { [slot]: src } } })));
  return (
    <Panel title="Collection pictures">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {SLOTS.map(({ slot, name }) => (
          <li key={slot}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-ivory-200">
              <Image src={pictures[slot] ?? PICTURES[slot]} alt="" fill sizes="300px" className="object-cover" />
            </div>
            <p className="mt-2 mb-2">{name}</p>
            <PhotoButton label="Change" onPhoto={(src) => save(slot, src)} />
            {pictures[slot] && (
              <button type="button" className="min-h-10 text-[0.95rem] text-navy-800 underline underline-offset-4" onClick={() => save(slot, "")}>
                Use the original
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 empty:hidden"><Problem>{problem}</Problem></div>
    </Panel>
  );
}

/* ----------------------------------------------------- exhibitions and popups */

const PLACES = [
  { key: "inPopup", label: "Popup", hint: "once per visitor" },
  { key: "inHome", label: "Home page", hint: "“Meet us in person”" },
  { key: "inBar", label: "Top bar", hint: "thin line on every page" },
] as const;

function Notices({ list, onChange }: { list: Entry[]; onChange: (list: Entry[]) => void }) {
  const [editing, setEditing] = useState<Entry | "new" | null>(null);
  const { busy, problem, run } = useAction();
  if (editing) return <NoticeForm entry={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={(l) => (onChange(l), setEditing(null))} />;
  return (
    <Panel
      title="Exhibitions and popups"
      action={
        <span className="flex gap-2">
          <button type="button" className={button.quiet} onClick={() => go({ tab: "posters" })}>
            Make a poster
          </button>
          <button type="button" className={button.primary} onClick={() => setEditing("new")}>
            Add
          </button>
        </span>
      }
    >
      {list.length === 0 ? (
        <p className="text-ink-soft">Nothing yet. Add an exhibition, a new collection or an offer, and choose where it shows.</p>
      ) : (
        <ul className="divide-y divide-sand-300/70">
          {list.map((n) => (
            <li key={n.id} className="flex gap-3 py-3 first:pt-0">
              <span className="relative h-18 w-18 shrink-0 overflow-hidden rounded-lg bg-ivory-200">{n.photo && <Image src={n.photo} alt="" fill sizes="72px" className="object-cover" />}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-navy-800">{n.title}</p>
                <p className="text-ink-soft">{[dateRange(n), n.place].filter(Boolean).join(", ")}</p>
                <p className={`text-sm ${n.active && !n.over ? "text-[#17603c]" : "text-ink-soft"}`}>
                  {n.over ? "Over, no longer shown" : !n.active ? "Switched off" : `Showing: ${PLACES.filter((p) => n[p.key]).map((p) => p.label.toLowerCase()).join(", ") || "nowhere yet"}`}
                </p>
                <div className="mt-2 flex flex-wrap items-start gap-2">
                  <button type="button" className={button.quiet} onClick={() => setEditing(n)}>
                    Change
                  </button>
                  {!n.over && (
                    <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => onChange(await api<Entry[]>(`admin/notices/${n.id}`, { method: "PATCH", body: { active: !n.active } })))}>
                      {n.active ? "Switch off" : "Switch on"}
                    </button>
                  )}
                  <ConfirmButton label="Delete" ask={`Delete “${n.title}”?`} yes="Delete" disabled={busy} onYes={() => void run(async () => onChange(await api<Entry[]>(`admin/notices/${n.id}`, { method: "DELETE" })))} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
    </Panel>
  );
}

function NoticeForm({ entry, onClose, onSaved }: { entry?: Entry; onClose: () => void; onSaved: (list: Entry[]) => void }) {
  const [photo, setPhoto] = useState(entry?.photo ?? "");
  // Swapping a poster for an ordinary photo brings the words back beside it.
  const isPoster = Boolean(entry?.isPoster && photo === entry.photo);
  const { busy, problem, run } = useAction();
  const text = (name: keyof Entry & string, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => <input id={id} name={name} defaultValue={(entry?.[name] as string) ?? ""} className={input} {...more} />}
    </Field>
  );
  return (
    <Panel title={entry ? "Change it" : "Add an exhibition or popup"}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const str = (k: string) => String(f.get(k) ?? "").trim();
          const body = {
            title: str("title"), message: str("message"), place: str("place"), timing: str("timing"), startsOn: str("startsOn"), endsOn: str("endsOn"), buttonLabel: str("buttonLabel"), buttonLink: str("buttonLink"),
            photo, isPoster, inPopup: f.has("inPopup"), inHome: f.has("inHome"), inBar: f.has("inBar"), active: true,
          };
          void run(async () => onSaved(await api<Entry[]>(entry ? `admin/notices/${entry.id}` : "admin/notices", { method: entry ? "PATCH" : "POST", body })));
        }}
      >
        {text("title", "Title", { required: true, maxLength: 80, placeholder: "Sankranti exhibition" })}
        <div className="grid grid-cols-2 gap-3">
          {text("startsOn", "First day", { type: "date" })}
          {text("endsOn", "Last day", { type: "date" })}
        </div>
        <p className="!mt-1 text-sm text-ink-soft">It leaves the site by itself after the last day. No dates means it stays until you switch it off.</p>
        {text("place", "Place (optional)", { maxLength: 160, placeholder: "Krantivira Maidan, Ponda, stall 70" })}
        {text("timing", "Timing (optional)", { maxLength: 80, placeholder: "11 am to 8 pm" })}
        <Field label="Message (optional)">{(id) => <textarea id={id} name="message" rows={3} maxLength={400} defaultValue={entry?.message} className={input} />}</Field>
        {isPoster && <p className="rounded-xl bg-ivory-100 px-3 py-2 text-ink-soft">This one shows your poster. If you change the dates or place here, make a new poster too.</p>}
        <div className="flex items-center gap-3">
          {photo && (
            <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-ivory-200">
              <Image src={photo} alt="" fill sizes="96px" className="object-cover" />
            </span>
          )}
          <PhotoButton label={photo ? "Change photo" : "Add a photo"} onPhoto={setPhoto} />
          {photo && (
            <button type="button" className={button.danger} onClick={() => setPhoto("")}>
              Remove
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {text("buttonLabel", "Button (optional)", { maxLength: 30, placeholder: "Get directions" })}
          {text("buttonLink", "Button opens", { maxLength: 500, placeholder: "https://maps.app.goo.gl/…" }, "A page such as /shop, or a full https link.")}
        </div>
        <fieldset>
          <legend className="mb-1 text-sm text-navy-800">Where it shows</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {PLACES.map((p) => (
              <label key={p.key} className="flex min-h-14 cursor-pointer items-center rounded-xl gap-3 border border-sand-300 px-3 py-2 has-checked:border-navy-800 has-checked:bg-navy-100">
                <input type="checkbox" name={p.key} defaultChecked={entry ? entry[p.key] : true} className="size-5 accent-navy-800" />
                <span>
                  {p.label}
                  <span className="block text-sm text-ink-soft">{p.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Problem>{problem}</Problem>
        <div className="flex gap-2">
          <button className={`${button.primary} flex-1`} disabled={busy}>
            {entry ? "Save" : "Save and show it"}
          </button>
          <button type="button" className={button.quiet} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Panel>
  );
}
