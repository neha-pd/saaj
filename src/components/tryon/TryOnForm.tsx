"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { asset } from "@/lib/asset";
import { CameraIcon } from "@/components/ui/Icons";
import { ApiError, api, messageOf } from "@/lib/shop-api";

export type TryOnStatus = { ready: boolean; left: number; prompt: string; signedIn?: boolean };

/** The model takes photos under 512 pixels a side, and a small file is quicker on a phone. */
async function shrink(source: Blob) {
  const picture = await createImageBitmap(source, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This browser can't open that photo. Use a JPG, PNG or WebP.");
  });
  const scale = Math.min(1, 508 / Math.max(picture.width, picture.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("That photo couldn't be prepared."))), "image/jpeg", 0.92));
}

/**
 * Two photos in, one picture out: a person and a saree. Customers use it on a saree's page,
 * and the team uses it to make model photos. The instructions stay on the server.
 */
export function TryOnForm({ status, path, name, sareePhotos, people = [], personLabel, agree, children, onResult }: {
  status: TryOnStatus;
  path: string;
  name: string;
  sareePhotos: { src: string }[];
  /** Ready-made people to pick from (the team's model). */
  people?: string[];
  personLabel: string;
  agree: string;
  /** Buttons shown under a finished picture. */
  children: (picture: { url: string; blob: Blob }) => React.ReactNode;
  onResult?: () => void;
}) {
  const [person, setPerson] = useState<{ url: string; blob?: Blob } | null>(people[0] ? { url: people[0] } : null);
  const [saree, setSaree] = useState(sareePhotos[0]?.src ?? "");
  const [picture, setPicture] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [useGemini, setUseGemini] = useState(!status.ready || status.left === 0);

  // Pictures live only in this page's memory: let go of them when they change.
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);

  async function make(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!person || !saree) return;
    setBusy(true);
    setProblem(null);
    try {
      const read = async (src: string) => (await fetch(asset(src))).blob();
      const form = new FormData();
      form.set("person", await shrink(person.blob ?? (await read(person.url))), "person.jpg");
      form.set("saree", await shrink(await read(saree)), "saree.jpg");
      form.set("agreed", "yes");
      const res = await fetch(`/api/${path}`, { method: "POST", body: form });
      if (!res.ok) {
        const said = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        throw new ApiError(res.status, said?.code ?? "", said?.error ?? "The preview didn't work this time.");
      }
      const blob = await res.blob();
      setPicture({ url: URL.createObjectURL(blob), blob });
      onResult?.();
    } catch (x) {
      setProblem(messageOf(x));
      if (x instanceof ApiError && (x.code === "limit" || x.code === "off")) setUseGemini(true);
    } finally {
      setBusy(false);
    }
  }

  if (picture) {
    return (
      <div className="space-y-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture that exists only in this page */}
        <img src={picture.url} alt={`Preview of ${name}`} className="mx-auto max-h-[62dvh] rounded-2xl" />
        <p className="text-center leading-relaxed text-ink-soft">A preview made by AI. The real saree&rsquo;s colour and weave can look a little different.</p>
        <div className="grid gap-3 sm:grid-cols-2">{children(picture)}</div>
        <button type="button" className="min-h-11 w-full text-ink-soft underline underline-offset-4" onClick={() => setPicture(null)}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={make} className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="mb-2">{personLabel}</p>
            <label className="group relative grid aspect-[3/4] cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-navy-800/25 bg-ivory-100 text-center focus-within:border-rose-600 hover:border-navy-800">
              {person ? (
                // eslint-disable-next-line @next/next/no-img-element -- may be a photo from this phone
                <img src={person.blob ? person.url : asset(person.url)} alt="Chosen photo" className="absolute inset-0 size-full object-cover object-top" />
              ) : (
                <span className="grid justify-items-center gap-2 p-3 text-navy-800">
                  <CameraIcon size={32} />
                  Add a photo
                </span>
              )}
              {person && <span className="absolute inset-x-2 bottom-2 rounded-full bg-white py-1.5 text-[0.95rem] text-navy-800">Change</span>}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setPerson({ url: URL.createObjectURL(file), blob: file });
                }}
              />
            </label>
          </div>
          <div>
            <p className="mb-2">The saree</p>
            <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-ivory-200">{saree && <Image src={saree} alt={name} fill sizes="240px" className="object-cover object-top" />}</div>
          </div>
        </div>
        {(people.length > 1 || sareePhotos.length > 1) && (
          <div className="grid grid-cols-2 gap-3">
            {[{ list: people, on: person?.url, pick: (src: string) => setPerson({ url: src }) }, { list: sareePhotos.map((p) => p.src), on: saree, pick: setSaree }].map((g, i) => (
              <div key={i} className="flex flex-wrap gap-1.5">
                {g.list.length > 1 &&
                  g.list.slice(0, 6).map((src, n) => (
                    <button key={src} type="button" aria-label={`Use photo ${n + 1}`} aria-pressed={g.on === src} onClick={() => g.pick(src)} className={`relative h-16 w-12 overflow-hidden rounded-lg bg-ivory-200 outline-2 outline-offset-1 ${g.on === src ? "outline-rose-600" : "outline-transparent"}`}>
                      <Image src={src} alt="" fill sizes="48px" className="object-cover object-top" />
                    </button>
                  ))}
              </div>
            ))}
          </div>
        )}
        <p className="leading-relaxed text-ink-soft">Best photo: standing, facing the camera, whole body, good light.</p>

        {!useGemini && (
          <>
            <label className="flex cursor-pointer items-start gap-3 leading-snug">
              <input type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-rose-600" />
              {agree}
            </label>
            {problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{problem}</p>}
            <button className="btn-primary w-full" disabled={busy || !person}>
              {busy ? "Draping the saree…" : "Show me"}
            </button>
            <p className="text-center text-ink-soft" aria-live="polite">{busy ? "This takes about half a minute." : `${status.left} free ${status.left === 1 ? "preview" : "previews"} left today`}</p>
          </>
        )}
      </form>
      {useGemini ? (
        <>
          {problem && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{problem}</p>}
          <GeminiWay prompt={status.prompt} saree={saree} name={name} />
        </>
      ) : (
        <button type="button" className="mt-2 min-h-11 w-full text-ink-soft underline underline-offset-4" onClick={() => setUseGemini(true)}>
          Use my own Gemini app instead
        </button>
      )}
    </div>
  );
}

/** Costs nobody anything: the same instructions, used in the visitor's own free Gemini app. */
function GeminiWay({ prompt, saree, name }: { prompt: string; saree: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const words = prompt.replaceAll("image 0", "the first photo").replaceAll("image 1", "the second photo");
  const step = "flex items-center justify-between gap-4 border-b border-navy-800/10 py-3.5 last:border-0";
  return (
    <div className="mt-5 rounded-2xl bg-rose-50 p-5">
      <p className="text-lg text-navy-800">Make it free in your Gemini app</p>
      <ol className="mt-1">
        <li className={step}>
          <span>1. Save the saree photo</span>
          <a href={asset(saree)} download={`${name}.webp`} className="btn-outline min-h-11 !px-4">Save</a>
        </li>
        <li className={step}>
          <span>2. Copy our ready instructions</span>
          <button
            type="button"
            className="btn-outline min-h-11 !px-4"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(words);
                setCopied(true);
              } catch {
                window.prompt("Copy this:", words);
              }
            }}
          >
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
        </li>
        <li className={step}>
          <span>3. In Gemini, add your photo first, then the saree, and paste</span>
          <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer" className="btn-primary min-h-11 !px-4">Open</a>
        </li>
      </ol>
    </div>
  );
}

export function useTryOnStatus(path: string, open: boolean, again: unknown = null) {
  const [status, setStatus] = useState<TryOnStatus | null>(null);
  useEffect(() => {
    if (open) api<TryOnStatus>(path).then(setStatus, () => setStatus({ ready: false, left: 0, prompt: "" }));
  }, [path, open, again]);
  return status;
}
