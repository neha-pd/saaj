"use client";

import { useEffect, useState } from "react";
import { reloadOnce } from "@/lib/fresh-start";

export default function PageError({ error }: { error: Error }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    console.error(error);
    if (reloadOnce()) return;
    const t = setTimeout(() => setShown(true), 0);
    return () => clearTimeout(t);
  }, [error]);
  if (!shown) return <div className="min-h-[60vh]" />;
  return (
    <section className="container-saaj min-h-[55vh] pt-16 pb-24 md:pt-24">
      <h1 className="max-w-3xl text-[2.25rem] md:text-[clamp(3rem,4.4vw,4.25rem)]">This page didn&rsquo;t open</h1>
      <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-soft">Check your internet and try again. Your bag is safe.</p>
      <button type="button" className="btn-primary mt-8" onClick={() => window.location.reload()}>
        Try again
      </button>
    </section>
  );
}
