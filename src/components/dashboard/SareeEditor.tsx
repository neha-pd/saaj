"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { TryOnForm, useTryOnStatus } from "@/components/tryon/TryOnForm";
import { CameraIcon } from "@/components/ui/Icons";
import { COLOUR_NAMES, hexFor, type Colour } from "@/lib/colours";
import { coloursInPhoto } from "@/lib/photo-colours";
import { collections } from "@/lib/products";
import { photoForm } from "@/lib/resize-photo";
import { api, messageOf } from "@/lib/shop-api";
import { FACE, Switch, type FullSaree, type SareePhoto } from "./content-bits";
import { go } from "./Dashboard";
import { PhotoPicker } from "./PhotoPicker";
import { ConfirmButton, CopyButton, Field, PageTitle, Panel, Problem, button, choice, input, inr, textButton, useAction } from "./ui";

const number = (v: FormDataEntryValue | null) => {
  const digits = String(v ?? "").replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
};

/* --------------------------------------------------------------- photo slots */

const SLOTS = [
  { id: "front", name: "Front", about: "the main photo" },
  { id: "pallu", name: "Pallu", about: "shown when someone points at the saree" },
  { id: "own", name: "Your own photo", about: "the page says “Our own photo” on it" },
] as const;
type Slot = (typeof SLOTS)[number]["id"];

/** Which photo stands in which slot. The website shows them in this same order. */
const inSlots = (photos: SareePhoto[]) => ({ front: photos[0], pallu: photos.slice(1).find((p) => !p.own), own: photos.find((p) => p.own) });

/** Puts a freshly added photo (the last one) in its slot. The photo that was there goes, unless it also stands in another slot. */
function placed(photos: SareePhoto[], slot: Slot): SareePhoto[] {
  const added = photos[photos.length - 1];
  const others = photos.slice(0, -1);
  const now = inSlots(others);
  if (slot === "front") return [added, ...others.filter((p) => p !== now.front || p.own)];
  if (slot === "pallu") {
    const rest = others.filter((p) => p !== now.pallu);
    return [...rest.slice(0, 1), added, ...rest.slice(1)];
  }
  const rest = others.filter((p) => p !== now.own || p === now.front);
  const at = inSlots(rest).pallu ? 2 : 1;
  return [...rest.slice(0, at), { ...added, own: true }, ...rest.slice(at)];
}

type Waiting = Partial<Record<Slot, { file: File; url: string }>>;

export function SareeEditor({ saree, all, changed, isOwner }: { saree?: FullSaree; /** Every saree, for the fabrics and weaves already in use. */ all: FullSaree[]; changed: () => void; isOwner: boolean }) {
  const [current, setCurrent] = useState(saree);
  const [colours, setColours] = useState<Colour[]>(saree?.colours ?? []);
  const [found, setFound] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [touched, setTouched] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  /** Photos chosen before a new saree has been saved. */
  const [waiting, setWaiting] = useState<Waiting>({});
  const [show, setShow] = useState(true);
  const [before, setBefore] = useState<{ photos: SareePhoto[]; name: string } | null>(null);
  const [typed, setTyped] = useState({ name: saree?.name ?? "", fabric: saree?.fabric ?? "", badge: saree?.badge ?? "", price: saree?.price ?? null, mrp: saree?.mrp ?? null });
  const save = useAction();
  const quick = useAction();
  const looking = useAction();
  const s = current;
  const path = `admin/sarees/${s?.slug}`;
  const used = useMemo(() => {
    const list = (key: "fabric" | "weave" | "length") => [...new Set(all.map((x) => x[key].trim()).filter(Boolean))].sort();
    return { fabric: list("fabric"), weave: list("weave"), length: list("length") };
  }, [all]);

  useEffect(() => {
    if (!touched) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [touched]);

  const update = (next: FullSaree) => {
    setCurrent(next);
    // The first photo brings the colours with it. Anything already typed here stays.
    setColours((mine) => (mine.length ? mine : next.colours));
    changed();
  };
  const patch = (body: Partial<FullSaree>) => api<FullSaree>(path, { method: "PATCH", body });
  const recolour = (next: Colour[]) => {
    setColours(next);
    setTouched(true);
    setSaved(false);
  };
  const say = (list: Colour[]) => setFound(list.length ? `This looks ${list.map((c) => c.name.toLowerCase()).join(" and ")}. You can change it below.` : "The colour couldn't be read. Please choose it below.");

  /** For a saved saree the photo goes up at once. For a new one it waits for "Save". */
  const put = (slot: Slot, file: File) =>
    quick.run(async () => {
      if (!s) {
        const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
          throw new Error(`${file.name} isn't a photo this browser can open. Use a JPG, PNG or WebP.`);
        });
        if (slot === "front") {
          const list = coloursInPhoto(picture);
          if (list.length) setColours(list);
          say(list);
        }
        picture.close();
        if (waiting[slot]) URL.revokeObjectURL(waiting[slot].url);
        const url = URL.createObjectURL(file);
        setWaiting((w) => ({ ...w, [slot]: { file, url } }));
        setTouched(true);
        return;
      }
      const old = s.photos;
      const added = await api<FullSaree>(`${path}/photos`, { form: await photoForm(file, slot === "pallu" ? `${s.name}, the pallu` : s.name) });
      const next = await patch({ photos: placed(added.photos, slot) });
      update(next);
      if (!s.colours.length) say(next.colours);
      if (inSlots(old)[slot]) setBefore({ photos: old, name: SLOTS.find((x) => x.id === slot)!.name.toLowerCase() });
    });

  const findColours = () =>
    looking.run(async () => {
      const main = await openPhoto(s!.photos[0].src);
      const { colours: list } = await api<{ colours: Colour[] }>(`${path}/colours`, { body: { colours: main ? coloursInPhoto(main) : [] } });
      recolour(list);
      say(list);
    });

  const submit = (form: HTMLFormElement) => {
    const f = new FormData(form);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const [stock, price, mrp, instagramUrl] = [number(f.get("stock")), number(f.get("price")), number(f.get("mrp")), str("instagramUrl")];
    const wrong: Record<string, string> = {
      ...(!str("name") && { name: "Give the saree a name." }),
      ...(price === 0 && { price: "Write a price above zero, or leave it empty." }),
      ...(mrp != null && (price == null || mrp <= price) && { mrp: "The usual price must be higher than the price." }),
      ...(instagramUrl && !/^https:\/\/([\w-]+\.)?instagram\.com\//.test(instagramUrl) && { instagramUrl: "Use an instagram.com link that starts with https://" }),
    };
    setErrors(wrong);
    if (Object.keys(wrong).length) return form.querySelector<HTMLInputElement>(`[name="${Object.keys(wrong)[0]}"]`)?.focus();
    const body = {
      // Only when edited: a sale made while this form was open must not be undone by saving something else.
      ...(stock !== (s?.stock ?? null) && { stock }),
      name: str("name"), code: str("code") || null, price, mrp, description: str("description"),
      fabric: str("fabric"), weave: str("weave"), length: str("length"), blousePiece: str("blousePiece"), border: str("border"), pallu: str("pallu"), care: str("care"), badge: str("badge"), instagramUrl,
      collections: f.getAll("collections").map(String), colours: colours.filter((c) => c.name.trim()), rank: number(f.get("rank")) || 99, nameIsPlaceholder: false,
    };
    void save.run(async () => {
      if (s) {
        update(await patch(body));
        setSaved(true);
        setTouched(false);
        return;
      }
      let made = await api<FullSaree>("admin/sarees", { body });
      setTouched(false);
      try {
        for (const { id } of SLOTS) {
          const photo = waiting[id];
          if (!photo) continue;
          made = await api<FullSaree>(`admin/sarees/${made.slug}/photos`, { form: await photoForm(photo.file, id === "pallu" ? `${made.name}, the pallu` : made.name) });
          made = await api<FullSaree>(`admin/sarees/${made.slug}`, { method: "PATCH", body: { photos: placed(made.photos, id) } });
        }
        if (show && made.photos.length) await api(`admin/sarees/${made.slug}`, { method: "PATCH", body: { hidden: false } });
      } catch (e) {
        // The words are safe. Carry on here as an ordinary, saved saree.
        update(made);
        throw new Error(`The saree is saved, but a photo couldn't be added. ${messageOf(e)}`);
      }
      changed();
      go({ add: null, saree: null });
    });
  };

  const text = (name: "fabric" | "weave" | "length" | "blousePiece" | "border" | "pallu" | "care" | "badge" | "instagramUrl" | "code", label: string, hint?: string, options?: string[]) => (
    <Field label={label} hint={hint} error={errors[name]}>
      {(id) => (
        <>
          <input id={id} name={name} defaultValue={s?.[name] ?? ""} list={options?.length ? `${id}-list` : undefined} aria-invalid={Boolean(errors[name])} autoComplete="off" className={input} />
          {options?.length ? <datalist id={`${id}-list`}>{options.map((o) => <option key={o} value={o} />)}</datalist> : null}
        </>
      )}
    </Field>
  );
  const amount = (name: "price" | "mrp" | "stock" | "rank", label: string, hint?: string) => (
    <Field label={label} hint={hint} error={errors[name]}>
      {(id) => <input id={id} key={name === "stock" ? s?.stock : undefined} name={name} inputMode="numeric" maxLength={name === "rank" ? 3 : 8} defaultValue={s?.[name] ?? (name === "rank" ? 99 : "")} aria-invalid={Boolean(errors[name])} autoComplete="off" className={input} />}
    </Field>
  );
  const slots = inSlots(s?.photos ?? []);
  const pictureOf = (slot: Slot) => (s ? slots[slot]?.src : waiting[slot]?.url);
  const front = pictureOf("front");
  const back = () => (touched ? setLeaving(true) : go({ saree: null, add: null }));

  return (
    <div>
      <button type="button" className={textButton} onClick={back}>
        Back to sarees
      </button>
      {leaving && (
        <div className="my-3 max-w-xl rounded-xl border-[1.5px] border-rose-600/50 bg-rose-50 p-4" role="group" aria-label="Leave without saving?">
          <p className="font-semibold">Leave without saving your changes?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button.quiet} onClick={() => setLeaving(false)}>Stay here</button>
            <button type="button" className={button.primary} onClick={() => go({ saree: null, add: null })}>Leave</button>
          </div>
        </div>
      )}
      <PageTitle title={s?.name ?? "Add a saree"} line={s ? undefined : "Photos first: the colour is found from the front photo."}>
        {s && !s.hidden && <a className={textButton} href={`/products/${s.slug}/`} target="_blank" rel="noopener">See its page</a>}
      </PageTitle>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] xl:gap-8">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Panel title="Photos">
            <div className="dh-slots !grid-cols-3">
              {SLOTS.map(({ id, name }) => {
                const src = pictureOf(id);
                return (
                  <label key={id} className={`dh-slot focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-rose-600 ${src ? "dh-has" : ""} ${quick.busy ? "pointer-events-none opacity-60" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a photo that is still only on this device has no address the site can resize */}
                    {src ? s ? <Image src={src} alt="" fill sizes="240px" className={FACE} /> : <img src={src} alt="" className={FACE} /> : <CameraIcon size={26} />}
                    {src ? <b>{name}</b> : name}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={quick.busy}
                      aria-label={src ? `Change the photo: ${name}` : `Add a photo: ${name}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void put(id, file);
                      }}
                    />
                  </label>
                );
              })}
            </div>
            <p className="mt-3 text-ink-soft" role="status">
              {quick.busy ? "Adding the photo…" : found || "The front photo shows in the shop, the pallu when someone points at it. Your own photo tells customers this is the real saree."}
            </p>
            {before && !quick.busy && (
              <button type="button" className={textButton} onClick={() => void quick.run(async () => (update(await patch({ photos: before.photos })), setBefore(null)))}>
                Put the old {before.name} photo back
              </button>
            )}
            <div className="mt-2 empty:hidden"><Problem>{quick.problem}</Problem></div>
            {s && (
              <>
                <details className="group mt-3 border-t border-sand-300">
                  <summary className="flex min-h-13 cursor-pointer items-center font-bold">All {s.photos.length} photos and their order</summary>
                  <PhotoPicker
                    photos={s.photos}
                    name={s.name}
                    upload={async (form) => update(await api<FullSaree>(`${path}/photos`, { form }))}
                    onChange={(photos) => void quick.run(async () => update(await patch({ photos })))}
                  />
                </details>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-sand-300 pt-3">
                  {link ? (
                    <CopyButton text={link} label="Copy upload link" />
                  ) : (
                    <button type="button" className={button.quiet} disabled={quick.busy} onClick={() => void quick.run(async () => setLink((await api<{ url: string }>(`${path}/upload-link`, { body: {} })).url))}>
                      Get an upload link
                    </button>
                  )}
                  <p className="min-w-0 flex-1 basis-56 text-ink-soft">Send it to whoever has the photos. It works for 24 hours without signing in.</p>
                </div>
              </>
            )}
          </Panel>
          {s && s.photos.length > 0 && <ModelPhoto saree={s} add={async (form) => update(await api<FullSaree>(`${path}/photos`, { form }))} />}

          <form
            noValidate
            className="grid grid-cols-[minmax(0,1fr)] gap-4"
            onChange={(e) => {
              setSaved(false);
              setTouched(true);
              const f = new FormData(e.currentTarget);
              const str = (k: string) => String(f.get(k) ?? "").trim();
              setTyped({ name: str("name"), fabric: str("fabric"), badge: str("badge"), price: number(f.get("price")), mrp: number(f.get("mrp")) });
            }}
            onSubmit={(e) => {
              e.preventDefault();
              submit(e.currentTarget);
            }}
          >
            <Panel title="Name and price">
              <div className="grid gap-4">
                <Field label="Name" error={errors.name}>{(id) => <input id={id} name="name" maxLength={120} defaultValue={s?.name} aria-invalid={Boolean(errors.name)} autoComplete="off" className={input} />}</Field>
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  {amount("price", "Price (₹)", "Empty shows “Price on request”.")}
                  {amount("mrp", "Usual price (₹), if it's an offer", "Shown crossed out. Use only a price you really charged before.")}
                  {amount("stock", "Pieces", "Empty means not counted.")}
                  {text("code", "Your code (optional)", "For example, SK-102")}
                </div>
              </div>
            </Panel>
            <Panel title="What customers ask">
              <div className="grid gap-4">
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  {text("fabric", "Fabric", "Customers shop by this. Pick one you already use, or write a new one.", used.fabric)}
                  {text("weave", "Weave", "For example, Handloom, silk by cotton", used.weave)}
                  {text("border", "Border", "For example, Gold with green parrots")}
                  {text("pallu", "Pallu", "For example, Maroon with gold lotuses")}
                  {text("length", "Length", "For example, 6.25 m", used.length)}
                  {text("blousePiece", "Blouse piece", "For example, Included, 0.8 m")}
                </div>
                {text("care", "Care")}
                <Field label="Description" hint="One or two lines about how it looks.">{(id) => <textarea id={id} name="description" rows={3} maxLength={3000} defaultValue={s?.description} className={input} />}</Field>
              </div>
            </Panel>
            <Panel title="Where customers find it">
              <div className="grid gap-5">
                <fieldset>
                  <legend className="field-label">Colours</legend>
                  <p className="mb-2 text-ink-soft">For the shop&rsquo;s colour filter. The saree&rsquo;s own colour comes first, then the border.</p>
                  <datalist id="colour-names">{COLOUR_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
                  <div className="space-y-2.5">
                    {colours.map((c, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input type="color" aria-label={`Shade of colour ${i + 1}`} value={c.hex} onChange={(e) => recolour(colours.map((x, n) => (n === i ? { ...x, hex: e.target.value } : x)))} className="size-13 shrink-0 cursor-pointer rounded-lg border-[1.5px] border-navy-800/35 bg-white p-1" />
                        <input aria-label={`Name of colour ${i + 1}`} value={c.name} maxLength={40} list="colour-names" autoComplete="off" onChange={(e) => recolour(colours.map((x, n) => (n === i ? { name: e.target.value, hex: COLOUR_NAMES.includes(e.target.value) ? hexFor(e.target.value)! : x.hex } : x)))} className={input} />
                        <button type="button" className={`${button.danger} !px-3`} aria-label={`Remove ${c.name || `colour ${i + 1}`}`} onClick={() => recolour(colours.filter((_, n) => n !== i))}>
                          Remove
                        </button>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      {s && s.photos.length > 0 && (
                        <button type="button" className={button.quiet} disabled={looking.busy} onClick={() => void findColours()}>
                          {looking.busy ? "Looking…" : "Find from the front photo"}
                        </button>
                      )}
                      {colours.length < 8 && (
                        <button type="button" className={button.quiet} onClick={() => recolour([...colours, { name: "", hex: "#a01050" }])}>
                          Add a colour
                        </button>
                      )}
                    </div>
                    <Problem>{looking.problem}</Problem>
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="field-label">Collections</legend>
                  <div className="flex flex-wrap gap-2">
                    {collections.map((c) => (
                      <label key={c.slug} className={`${choice(false)} cursor-pointer has-checked:border-navy-800 has-checked:bg-navy-800 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rose-600`}>
                        <input type="checkbox" name="collections" value={c.slug} defaultChecked={s?.collections.includes(c.slug)} className="sr-only" />
                        {c.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  {text("badge", "Label on the photo (optional)", "For example, Back in stock")}
                  {amount("rank", "Place in the shop", "1 comes first under “Featured”.")}
                </div>
                {text("instagramUrl", "Instagram post link (optional)")}
              </div>
            </Panel>
            <Problem>{save.problem}</Problem>
            <div className="sticky bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-10 rounded-xl bg-white p-2 shadow-[0_8px_30px_rgb(16_35_63/0.18)] min-[800px]:bottom-4">
              <button className={`${button.primary} w-full`} disabled={save.busy || quick.busy}>
                {save.busy ? "Saving…" : saved && !touched ? "Saved" : s ? "Save changes" : front && show ? "Put it on the website" : "Save it, hidden"}
              </button>
            </div>
          </form>

          {s && isOwner && (
            <ConfirmButton
              label="Delete this saree"
              ask={`Delete ${s.name} for good? Past orders keep its name and price. To take it off the website for now, hide it instead.`}
              yes="Delete it"
              disabled={quick.busy}
              onYes={() =>
                void quick.run(async () => {
                  await api(path, { method: "DELETE" });
                  changed();
                  go({ saree: null });
                })
              }
            />
          )}
        </div>

        <aside className="order-first grid gap-4 lg:sticky lg:top-5 lg:order-none" aria-label="In the shop">
          <div className="rounded-xl bg-white p-4">
            {s ? (
              <Switch on={!s.hidden} label={s.hidden ? (s.photos.length ? "Hidden" : "Hidden, needs a photo") : "On the website"} disabled={quick.busy || (s.hidden && !s.photos.length)} onChange={(on) => void quick.run(async () => update(await patch({ hidden: !on })))} />
            ) : (
              <Switch on={show} label={show ? "On the website when saved" : "Hidden when saved"} onChange={setShow} />
            )}
          </div>
          <div className="hidden rounded-xl bg-white p-4 lg:block">
            <p className="mb-2.5 font-semibold">How it looks in the shop</p>
            <div className="relative aspect-[2/2.86] overflow-hidden rounded-md bg-ivory-200">
              {/* eslint-disable-next-line @next/next/no-img-element -- same as above */}
              {front ? s ? <Image src={front} alt="" fill sizes="240px" className="object-cover" /> : <img src={front} alt="" className="size-full object-cover" /> : <span className="grid h-full place-items-center text-ink-soft">No photo yet</span>}
              {typed.badge && <span className="absolute top-2.5 left-2.5 rounded-[5px] bg-white px-2.5 pt-1.5 pb-0.5 text-[0.95rem] leading-tight font-bold">{typed.badge}</span>}
            </div>
            <p className="mt-3 text-[1.1rem] leading-snug font-semibold">{typed.name || "Name"}</p>
            <p className="text-ink-soft">{typed.fabric}</p>
            <p className="text-xl font-bold">
              {typed.price ? inr(typed.price) : "Price on request"}
              {typed.price && typed.mrp && typed.mrp > typed.price ? <span className="ml-2 text-base font-normal text-ink-soft line-through">{inr(typed.mrp)}</span> : null}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Null when the photo can't be opened: the server can still look at it. */
const openPhoto = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new window.Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });

/** Models from the shop's own pictures, to drape a saree on. */
const MODELS = ["/site/w-rani-1.webp", "/site/w-mustard-1.webp", "/site/w-lotuspallu-1.webp", "/site/w-paithani-1.webp"];

function ModelPhoto({ saree, add }: { saree: FullSaree; add: (form: FormData) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState(0);
  const [added, setAdded] = useState<string | null>(null);
  const status = useTryOnStatus("admin/try-on", open, made);
  const { busy, problem, run } = useAction();
  return (
    <Panel
      title="Model photo"
      action={
        <button type="button" className={button.quiet} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Make one"}
        </button>
      }
    >
      <p className="text-ink-soft">Shows this saree on a model, from its own photo. Check the colour and border against the real saree before you use it.</p>
      {open && status && (
        <div className="mt-4 max-w-md">
          <TryOnForm status={status} path="admin/try-on" name={saree.name} sareePhotos={saree.photos} people={MODELS} personLabel="The model" agree="If I add someone's photo, they are 18 or older and said yes." onResult={() => setMade((n) => n + 1)}>
            {(picture) => (
              <>
                <button
                  type="button"
                  className={`${button.primary} sm:col-span-2`}
                  disabled={busy || added === picture.url}
                  onClick={() => void run(async () => (await add(await photoForm(new File([picture.blob], "model.jpg", { type: picture.blob.type }), `${saree.name}, worn`)), setAdded(picture.url)))}
                >
                  {added === picture.url ? "Added to this saree" : busy ? "Adding…" : "Add to this saree"}
                </button>
                <div className="empty:hidden sm:col-span-2"><Problem>{problem}</Problem></div>
              </>
            )}
          </TryOnForm>
        </div>
      )}
    </Panel>
  );
}
