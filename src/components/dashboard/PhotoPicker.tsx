"use client";

import Image from "next/image";
import { useState } from "react";
import { photoForm } from "@/lib/resize-photo";
import { messageOf } from "@/lib/shop-api";
import type { Photo } from "./types";
import { Problem, button } from "./ui";

/** Shows a saree's photos and adds more. Used in the dashboard and on the upload link. */
export function PhotoPicker({
  photos,
  name,
  upload,
  onChange,
}: {
  photos: Photo[];
  name: string;
  /** Sends one photo. */
  upload: (form: FormData) => Promise<unknown>;
  /** Reorder and remove. Left out on the upload link, which can only add. */
  onChange?: (photos: Photo[]) => void;
}) {
  const [progress, setProgress] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function add(files: File[]) {
    setProblem(null);
    try {
      for (const [i, file] of files.entries()) {
        setProgress(`Adding photo ${i + 1} of ${files.length}…`);
        await upload(await photoForm(file, name));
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
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.src}>
              <div className="relative aspect-[3/4] overflow-hidden bg-ivory-200">
                <Image src={p.src} alt={`Photo ${i + 1}`} fill sizes="180px" className="object-cover" />
                {i === 0 && <span className="absolute bottom-0 left-0 bg-navy-800 px-2 py-0.5 text-xs text-ivory-50">Main photo</span>}
              </div>
              {onChange && (
                <div className="mt-1 flex justify-between text-sm">
                  {i > 0 ? (
                    <button type="button" className="min-h-9 text-navy-800 underline underline-offset-2" onClick={() => move(i, i - 1)} aria-label={`Move photo ${i + 1} earlier`}>
                      Earlier
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="button" className="min-h-9 text-rose-700 underline underline-offset-2" onClick={() => onChange(photos.filter((x) => x !== p))} aria-label={`Remove photo ${i + 1}`}>
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <label className={`${button.quiet} w-full cursor-pointer focus-within:outline-2 focus-within:outline-rose-600 ${progress ? "pointer-events-none opacity-60" : ""}`}>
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
