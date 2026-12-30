"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { drawPoster, planFor, posterFile, type Asked } from "@/lib/poster";
import { photoForm } from "@/lib/resize-photo";
import { api, messageOf } from "@/lib/shop-api";

/**
 * Draws one poster that was asked for in chat and sends it to the photo tray. The shop's server opens this page by itself
 * (server/src/poster-maker.ts) and waits until data-poster says done or failed. The key in the address is good for a day.
 */
export function PosterMaker() {
  const path = `tray?t=${encodeURIComponent(useSearchParams().get("t") ?? "")}`;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"drawing" | "done" | "failed">("drawing");
  const [problem, setProblem] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const { poster, photos } = await api<{ poster: Asked | null; photos: unknown[] }>(path);
      if (!poster) throw new Error("There is no poster behind this link.");
      await drawPoster(canvas.current!, planFor(poster));
      // Opening the link again only shows the poster.
      if (!photos.length) await api(path, { form: await photoForm(await posterFile(canvas.current!, "poster.jpg"), poster.title, true) });
    })().then(
      () => setState("done"),
      (e) => (setProblem(messageOf(e)), setState("failed")),
    );
  }, [path]);
  return (
    <div data-poster={state} className="grid min-h-dvh place-items-center gap-4 bg-ivory-200 p-4">
      <canvas ref={canvas} className="h-auto max-h-[92dvh] w-auto max-w-full" />
      {state === "failed" && <p role="alert" id="poster-problem">{problem}</p>}
    </div>
  );
}
