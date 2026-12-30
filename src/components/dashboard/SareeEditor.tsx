"use client";

import { useState } from "react";
import { api } from "@/lib/shop-api";
import { collections } from "@/lib/products";
import { COLOUR_NAMES, hexFor, type Colour } from "@/lib/colours";
import { coloursInPhoto } from "@/lib/photo-colours";
import { go } from "./Dashboard";
import { TryOnForm, useTryOnStatus } from "@/components/tryon/TryOnForm";
import { photoForm } from "@/lib/resize-photo";
import { PhotoPicker } from "./PhotoPicker";
import type { Saree } from "./types";
import { ConfirmButton, CopyButton, Field, Panel, Problem, button, input, useAction } from "./ui";

const number = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : Math.round(Number(v)));

export function SareeEditor({ saree, changed, isOwner }: { saree?: Saree; changed: () => void; isOwner: boolean }) {
  const [current, setCurrent] = useState(saree);
  const [colours, setColours] = useState(saree?.colours ?? []);
  const [saved, setSaved] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const save = useAction();
  const quick = useAction();
  const s = current;
  const path = `admin/sarees/${s?.slug}`;
  const update = (next: Saree) => {
    setCurrent(next);
    // The first photo brings the colours with it. Anything already typed here stays.
    setColours((mine) => (mine.length ? mine : next.colours));
    changed();
  };
  const looking = useAction();
  const findColours = () =>
    looking.run(async () => {
      const main = await openPhoto(s!.photos[0].src);
      setColours((await api<{ colours: Colour[] }>(`${path}/colours`, { body: { colours: main ? coloursInPhoto(main) : [] } })).colours);
      setSaved(false);
    });
  const text = (name: keyof Saree & string, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => <input id={id} name={name} defaultValue={(s?.[name] as string | null) ?? ""} className={input} />}
    </Field>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button type="button" className="min-h-11 text-navy-800 underline underline-offset-4" onClick={() => go({ saree: null, add: null })}>
        Back to sarees
      </button>
      <h1 className="text-3xl">{s?.name ?? "Add a saree"}</h1>

      {s && (
        <Panel title="Photos" action={!s.hidden ? <a className="text-navy-800 underline underline-offset-4" href={`/products/${s.slug}/`}>See its page</a> : undefined}>
          <p className="mb-3 text-sm text-ink-soft">The main photo shows in the shop. The second one shows when someone points at the saree, and comes next on its page.</p>
          <PhotoPicker
            photos={s.photos}
            name={s.name}
            upload={async (form) => update(await api<Saree>(`${path}/photos`, { form }))}
            onChange={(photos) => void quick.run(async () => update(await api<Saree>(path, { method: "PATCH", body: { photos } })))}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sand-300/70 pt-4">
            <button
              type="button"
              className={s.hidden ? button.primary : button.quiet}
              disabled={quick.busy || (s.hidden && !s.photos.length)}
              onClick={() => quick.run(async () => update(await api<Saree>(path, { method: "PATCH", body: { hidden: !s.hidden } })))}
            >
              {s.hidden ? "Put it on the site" : "Take it off the site"}
            </button>
            {link ? (
              <CopyButton text={link} label="Copy upload link" />
            ) : (
              <button type="button" className={button.quiet} disabled={quick.busy} onClick={() => quick.run(async () => setLink((await api<{ url: string }>(`${path}/upload-link`, { body: {} })).url))}>
                Get an upload link
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-ink-soft">{link ? "Send this link to whoever has the photos. It works for 24 hours without signing in." : s.hidden && !s.photos.length ? "Add a photo first, then you can put it on the site." : ""}</p>
          <Problem>{quick.problem}</Problem>
        </Panel>
      )}
      {s && s.photos.length > 0 && <ModelPhoto saree={s} add={async (form) => update(await api<Saree>(`${path}/photos`, { form }))} />}

      <form
        className="space-y-4"
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const str = (k: string) => String(f.get(k) ?? "").trim();
          const stock = number(f.get("stock"));
          const body = {
            // Only when edited: a sale made while this form was open must not be undone by saving something else.
            ...(stock !== (s?.stock ?? null) && { stock }),
            name: str("name"), code: str("code") || null, price: number(f.get("price")), mrp: number(f.get("mrp")), description: str("description"),
            fabric: str("fabric"), weave: str("weave"), length: str("length"), blousePiece: str("blousePiece"), care: str("care"), badge: str("badge"), instagramUrl: str("instagramUrl"),
            collections: f.getAll("collections"), colours: colours.filter((c) => c.name.trim()), rank: number(f.get("rank")) ?? 99, nameIsPlaceholder: false,
          };
          void save.run(async () => {
            if (s) {
              update(await api<Saree>(path, { method: "PATCH", body }));
              setSaved(true);
            } else {
              const made = await api<Saree>("admin/sarees", { body });
              changed();
              setCurrent(made);
              go({ add: null, saree: made.slug }, true);
            }
          });
        }}
      >
        <Panel title="Price and stock">
          <div className="space-y-3">
            <Field label="Saree name">{(id) => <input id={id} name="name" required maxLength={120} defaultValue={s?.name} className={input} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Price (₹)" hint="Empty shows “Price on request”.">
                {(id) => <input id={id} name="price" type="number" inputMode="numeric" min={1} step={1} defaultValue={s?.price ?? ""} className={input} />}
              </Field>
              <Field label="Usual price (₹, optional)" hint="Shown crossed out next to the price. Use only a price you really charged before.">
                {(id) => <input id={id} name="mrp" type="number" inputMode="numeric" min={1} step={1} defaultValue={s?.mrp ?? ""} className={input} />}
              </Field>
              <Field label="Pieces in stock" hint="Empty means not counted.">
                {(id) => <input id={id} key={s?.stock} name="stock" type="number" inputMode="numeric" min={0} step={1} defaultValue={s?.stock ?? ""} className={input} />}
              </Field>
              {text("code", "Your code", "e.g. SK-102")}
            </div>
          </div>
        </Panel>
        <Panel title="Details customers see">
          <div className="space-y-3">
            <Field label="Description">{(id) => <textarea id={id} name="description" rows={4} maxLength={3000} defaultValue={s?.description} className={input} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              {text("fabric", "Fabric", "e.g. Cotton silk")}
              {text("weave", "Weave", "e.g. Paithani, Kunbi")}
              {text("length", "Length", "e.g. 5.5 m")}
              {text("blousePiece", "Blouse piece", "e.g. Included, unstitched, 0.8 m")}
            </div>
            {text("care", "Care")}
            <fieldset>
              <legend className="mb-1 text-sm text-navy-800">Collections</legend>
              <div className="flex flex-wrap gap-2">
                {collections.map((c) => (
                  <label key={c.slug} className="flex min-h-11 cursor-pointer items-center rounded-xl border border-sand-300 px-3 text-[0.95rem] has-checked:border-navy-800 has-checked:bg-navy-100 has-focus-visible:outline-2 has-focus-visible:outline-rose-600">
                    <input type="checkbox" name="collections" value={c.slug} defaultChecked={s?.collections.includes(c.slug)} className="sr-only" />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-sm text-navy-800">Colours</legend>
              <p className="mb-2 text-sm text-ink-soft">Found from the first photo and used for the shop&rsquo;s colour filter. The saree&rsquo;s own colour comes first, then the border. Change them if they look wrong.</p>
              <datalist id="colour-names">{COLOUR_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
              <div className="space-y-2">
                {colours.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="color" aria-label={`Swatch ${i + 1}`} value={c.hex} onChange={(e) => setColours((all) => all.map((x, n) => (n === i ? { ...x, hex: e.target.value } : x)))} className="size-11 shrink-0 rounded-xl border border-sand-300 bg-white p-1" />
                    <input aria-label={`Colour ${i + 1} name`} value={c.name} maxLength={40} placeholder="Colour name" list="colour-names" onChange={(e) => setColours((all) => all.map((x, n) => (n === i ? { name: e.target.value, hex: COLOUR_NAMES.includes(e.target.value) ? hexFor(e.target.value)! : x.hex } : x)))} className={input} />
                    <button type="button" className={button.danger} onClick={() => setColours((all) => all.filter((_, n) => n !== i))}>
                      Remove
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  {s && s.photos.length > 0 && (
                    <button type="button" className={button.quiet} disabled={looking.busy} onClick={() => void findColours()}>
                      {looking.busy ? "Looking…" : "Find from the main photo"}
                    </button>
                  )}
                  {colours.length < 8 && (
                    <button type="button" className={button.quiet} onClick={() => setColours((all) => [...all, { name: "", hex: "#a8265d" }])}>
                      Add a colour
                    </button>
                  )}
                </div>
                <Problem>{looking.problem}</Problem>
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-3">
              {text("badge", "Label on the photo", "e.g. Back in stock")}
              {text("instagramUrl", "Instagram post link")}
              <Field label="Home page order" hint="The 4 lowest numbers show on the home page.">
                {(id) => <input id={id} name="rank" type="number" inputMode="numeric" min={1} max={999} defaultValue={s?.rank ?? 99} className={input} />}
              </Field>
            </div>
          </div>
        </Panel>
        <Problem>{save.problem}</Problem>
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 rounded-full border border-sand-300 bg-white p-1.5 shadow-lg shadow-navy-950/10 lg:bottom-4">
          <button className={`${button.primary} w-full`} disabled={save.busy}>
            {save.busy ? "Saving…" : saved ? "Saved" : s ? "Save changes" : "Save and add photos"}
          </button>
        </div>
      </form>

      {s && isOwner && (
        <ConfirmButton
          label="Delete this saree"
          ask={`Delete ${s.name} for good? Past orders keep its name and price. To take it off the site for now, hide it instead.`}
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
  );
}

/** Null when the photo can't be opened: the server can still look at it. */
const openPhoto = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });

/** Models from the site's own pictures, to drape a saree on. */
const MODELS = ["/site/p-navy.webp", "/site/p-rani.webp", "/site/p-lilac.webp", "/site/p-peacock.webp"];

function ModelPhoto({ saree, add }: { saree: Saree; add: (form: FormData) => Promise<unknown> }) {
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
                  onClick={() => run(async () => (await add(await photoForm(new File([picture.blob], "model.jpg", { type: picture.blob.type }), `${saree.name}, worn`)), setAdded(picture.url)))}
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
