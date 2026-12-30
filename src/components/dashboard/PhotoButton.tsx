"use client";

import { photoForm } from "@/lib/resize-photo";
import { api } from "@/lib/shop-api";
import { Problem, button, useAction } from "./ui";

/** Uploads one photo and hands back where it lives. */
export function PhotoButton({ label, onPhoto }: { label: string; onPhoto: (src: string) => Promise<unknown> | void }) {
  const { busy, problem, run } = useAction();
  return (
    <div>
      <label className={`${button.quiet} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-rose-600 ${busy ? "pointer-events-none opacity-60" : ""}`}>
        <span aria-live="polite">{busy ? "Adding…" : label}</span>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void run(async () => onPhoto((await api<{ src: string }>("admin/site-photos", { form: await photoForm(file, "") })).src));
          }}
        />
      </label>
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
    </div>
  );
}
