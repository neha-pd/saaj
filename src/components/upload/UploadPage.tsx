"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PhotoPicker } from "@/components/dashboard/PhotoPicker";
import type { Photo } from "@/components/dashboard/types";
import { Logo } from "@/components/ui/Logo";
import { Problem, button, useAction } from "@/components/dashboard/ui";
import { api, messageOf } from "@/lib/shop-api";

type View = { name: string; slug: string; photos: Photo[]; hidden: boolean; max: number };

/** Opened from a link that chat or the dashboard gives. The link is the key, so there is no sign-in. */
export function UploadPage() {
  const params = useSearchParams();
  const box = params.get("box");
  return box ? <PhotoTray token={box} /> : <SareePhotos token={params.get("t") ?? ""} />;
}

/** Photos for chat to use: for new sarees, posters or the home page. The same as the box inside the chat. */
function PhotoTray({ token }: { token: string }) {
  const path = `tray?t=${encodeURIComponent(token)}`;
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const show = (t: { photos: { src: string; name: string }[] }) => setPhotos(t.photos.map((p) => ({ src: p.src, alt: p.name, width: 3, height: 4 })));
  useEffect(() => void api<{ photos: { src: string; name: string }[] }>(path).then(show, (e) => setProblem(messageOf(e))), [path]);
  return (
    <div className="mx-auto w-full max-w-lg space-y-5 px-4 py-8">
      <Logo />
      <Problem>{problem}</Problem>
      {!photos && !problem && <p role="status">Opening…</p>}
      {photos && (
        <>
          <div>
            <h1 className="text-[2.25rem]">Photos for the chat</h1>
            <p className="mt-2 text-ink-soft">Add one or many. They go to your chat, not onto the website yet.</p>
          </div>
          <PhotoPicker photos={photos} name="" numbers look upload={async (form) => show(await api(path, { form }))} />
          {photos.length > 0 && (
            <p className="rounded-lg bg-mint p-4 text-lg leading-snug" role="status">
              {photos.length === 1 ? "1 photo is" : `${photos.length} photos are`} ready. Go back to the chat and say what to do, for example “Add these to stock, ₹2,400 each, one piece”.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function SareePhotos({ token }: { token: string }) {
  const path = `upload?t=${encodeURIComponent(token)}`;
  const [saree, setSaree] = useState<View | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const publish = useAction();

  const load = useCallback(() => api<View>(path).then(setSaree, (e) => setProblem(messageOf(e))), [path]);
  useEffect(() => void load(), [load]);

  return (
    <div className="mx-auto w-full max-w-lg space-y-5 px-4 py-8">
      <Logo />
      {problem && <Problem>{problem}</Problem>}
      {!saree && !problem && <p role="status">Opening…</p>}
      {saree && (
        <>
          <div>
            <h1 className="text-[2.25rem]">{saree.name}</h1>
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
            <p className="rounded-lg bg-mint p-4 text-lg" role="status">
              This saree is on the site.{" "}
              <a className="link" href={`/products/${saree.slug}/`}>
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
