"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PhotoPicker } from "@/components/dashboard/PhotoPicker";
import type { Photo } from "@/components/dashboard/types";
import { Problem, button, useAction } from "@/components/dashboard/ui";
import { api, messageOf } from "@/lib/shop-api";

type View = { name: string; slug: string; photos: Photo[]; hidden: boolean; max: number };

/** Opened from the link Gemini or the dashboard gives. The link is the key, so there is no sign-in. */
export function UploadPage() {
  const token = useSearchParams().get("t") ?? "";
  const path = `upload?t=${encodeURIComponent(token)}`;
  const [saree, setSaree] = useState<View | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const publish = useAction();

  const load = useCallback(() => api<View>(path).then(setSaree, (e) => setProblem(messageOf(e))), [path]);
  useEffect(() => void load(), [load]);

  return (
    <div className="mx-auto w-full max-w-lg space-y-5 px-4 py-8">
      <p className="font-display text-2xl text-navy-800">SAAJ</p>
      {problem && <Problem>{problem}</Problem>}
      {!saree && !problem && <p role="status">Opening…</p>}
      {saree && (
        <>
          <div>
            <h1 className="text-3xl">{saree.name}</h1>
            <p className="mt-2 text-ink-soft">Add the main photo first, then the pallu, border and back. Include one real photo of the cloth. Up to {saree.max} photos.</p>
          </div>
          <PhotoPicker photos={saree.photos} name={saree.name} upload={async (form) => setSaree(await api<View>(path, { form }))} />
          {saree.hidden ? (
            <button
              type="button"
              className={`${button.primary} w-full`}
              disabled={saree.photos.length === 0 || publish.busy}
              onClick={() => publish.run(async () => setSaree(await api<View>(path, { method: "PUT" })))}
            >
              Put it on the site
            </button>
          ) : (
            <p className="border border-sand-300 bg-white p-4" role="status">
              This saree is on the site.{" "}
              <a className="text-navy-800 underline underline-offset-4" href={`/products/${saree.slug}/`}>
                See its page
              </a>
            </p>
          )}
          <Problem>{publish.problem}</Problem>
        </>
      )}
    </div>
  );
}
