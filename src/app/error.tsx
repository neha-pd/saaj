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
      <h1 className="max-w-xl text-[2.25rem] leading-[1.06] md:text-[3.5rem]">
        This page <em className="text-rose-600">didn&rsquo;t open</em>
      </h1>
      <p className="mt-4 max-w-md leading-relaxed text-ink-soft md:text-lg">Check your internet and try again. Your bag is safe.</p>
      <button type="button" className="btn-primary mt-8" onClick={() => window.location.reload()}>
        Try again
      </button>
    </section>
  );
}
