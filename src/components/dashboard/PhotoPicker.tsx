"use client";

import Image from "next/image";
import { useState } from "react";
import { photoForm } from "@/lib/resize-photo";
import { messageOf } from "@/lib/shop-api";
import type { SareePhoto } from "./content-bits";
import { Problem, button } from "./ui";

const small = "min-h-11 justify-self-start text-left font-semibold underline underline-offset-4 hover:text-rose-600";

/** Shows a saree's photos and adds more. Used in the dashboard and on the upload link. */
export function PhotoPicker({
  photos,
  name,
  upload,
  onChange,
  numbers = false,
  look = false,
}: {
  photos: SareePhoto[];
  name: string;
  /** Sends one photo. */
  upload: (form: FormData) => Promise<unknown>;
  /** Reorder, mark and remove. Left out on the upload link, which can only add. */
  onChange?: (photos: SareePhoto[]) => void;
  /** Only numbers: none of them is a main photo. */
  numbers?: boolean;
  /** Also send a tiny copy, for chat to look at. */
  look?: boolean;
}) {
  const [progress, setProgress] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function add(files: File[]) {
    setProblem(null);
    try {
      for (const [i, file] of files.entries()) {
        setProgress(`Adding photo ${i + 1} of ${files.length}…`);
        await upload(await photoForm(file, name || file.name.replace(/\.[a-z0-9]+$/i, ""), look));
      }
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setProgress(null);
    }
  }

  const move = (from: number, to: number) => {
    const next = [...photos];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange?.(next);
  };

  return (
    <div className="space-y-3">
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.src}>
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-ivory-200">
                <Image src={p.src} alt={`Photo ${i + 1}`} fill sizes="200px" className="object-cover object-top" />
                <span className="absolute bottom-1.5 left-1.5 rounded-[5px] bg-white px-2 pt-1 pb-px text-[0.95rem] leading-snug font-bold">{i === 0 && !numbers ? "1, main photo" : i + 1}</span>
              </div>
              {onChange && (
                <div className="mt-1 grid">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 leading-tight">
                    <input type="checkbox" checked={Boolean(p.own)} onChange={(e) => onChange(photos.map((x) => (x === p ? { ...x, own: e.target.checked || undefined } : x)))} className="size-5 shrink-0 accent-navy-800" />
                    Our own photo
                  </label>
                  {i > 0 && (
                    <button type="button" className={small} onClick={() => move(i, 0)} aria-label={`Make photo ${i + 1} the main photo`}>
                      Make main
                    </button>
                  )}
                  {i > 1 && (
                    <button type="button" className={small} onClick={() => move(i, i - 1)} aria-label={`Move photo ${i + 1} earlier`}>
                      Move earlier
                    </button>
                  )}
                  <button type="button" className={`${small} text-rose-700`} onClick={() => onChange(photos.filter((x) => x !== p))} aria-label={`Remove photo ${i + 1}`}>
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <label className={`${button.quiet} w-full cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-rose-600 ${progress ? "pointer-events-none opacity-60" : ""}`}>
        <span aria-live="polite">{progress ?? (photos.length ? "Add more photos" : "Choose photos")}</span>
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={progress != null}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void add(files);
          }}
        />
      </label>
      <Problem>{problem}</Problem>
    </div>
  );
}
