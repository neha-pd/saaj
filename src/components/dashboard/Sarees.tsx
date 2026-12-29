"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { go } from "./Dashboard";
import { SareeEditor } from "./SareeEditor";
import type { Saree } from "./types";
import { Problem, button, input, inr, useAction } from "./ui";

export function Sarees({ version, changed, isOwner }: { version: number; changed: () => void; isOwner: boolean }) {
  const params = useSearchParams();
  const open = params.get("saree");
  const adding = params.get("add") === "saree";
  const [sarees, setSarees] = useState<Saree[] | null>(null);
  const [search, setSearch] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    api<Saree[]>("admin/sarees", { signal: stop.signal }).then(setSarees, (e) => stop.signal.aborted || setProblem(messageOf(e)));
    return () => stop.abort();
  }, [version]);

  if (adding || open) {
    const saree = open ? sarees?.find((s) => s.slug === open) : undefined;
    if (open && !saree) return <p className="py-10 text-center text-ink-soft" role="status">{sarees ? "That saree isn't here any more." : "Opening…"}</p>;
    return <SareeEditor key={open ?? "new"} saree={saree} changed={changed} isOwner={isOwner} />;
  }

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = sarees?.filter((s) => words.every((w) => [s.name, s.code, s.fabric, s.weave, ...s.colours.map((c) => c.name)].join(" ").toLowerCase().includes(w)));
  const replace = (next: Saree) => {
    setSarees((all) => all?.map((s) => (s.slug === next.slug ? next : s)) ?? null);
    changed();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Sarees</h1>
          {sarees && (
            <p className="mt-1 text-ink-soft">
              {sarees.filter((s) => !s.hidden).length} on the site, {sarees.filter((s) => s.hidden).length} hidden.
            </p>
          )}
        </div>
        <button type="button" className={button.primary} onClick={() => go({ add: "saree", saree: null })}>
          Add a saree
        </button>
      </div>
      <input type="search" aria-label="Search sarees" placeholder="Name, code, colour or fabric" value={search} onChange={(e) => setSearch(e.target.value)} className={input} />
      <Problem>{problem}</Problem>
      {!shown ? (
        !problem && <p className="py-10 text-center text-ink-soft" role="status">Loading sarees…</p>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-sand-300 px-4 py-14 text-center text-ink-soft">{search ? `Nothing matches “${search}”.` : "No sarees yet. Add the first one."}</p>
      ) : (
        <ul className="divide-y divide-sand-300/70 overflow-hidden rounded-2xl border border-sand-300 bg-white">
          {shown.map((s) => (
            <SareeRow key={s.slug} saree={s} onChange={replace} />
          ))}
        </ul>
      )}
    </div>
  );
}

function SareeRow({ saree: s, onChange }: { saree: Saree; onChange: (s: Saree) => void }) {
  const { busy, problem, run } = useAction();
  const change = (by: number) => run(async () => onChange(await api<Saree>(`admin/sarees/${s.slug}/stock`, { body: { change: by } })));
  const step = "grid size-11 place-items-center text-xl text-navy-800 hover:bg-ivory-200 disabled:opacity-40";
  return (
    <li className="p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-4">
        <button type="button" className="flex min-w-0 flex-1 basis-full items-center gap-3 text-left sm:basis-auto sm:gap-4" onClick={() => go({ saree: s.slug })}>
          <span className="relative h-18 w-14 shrink-0 overflow-hidden rounded-lg bg-ivory-200">{s.photos[0] && <Image src={s.photos[0].src} alt="" fill sizes="56px" className="object-cover" />}</span>
          <span className="min-w-0">
            <span className="block font-medium text-navy-800">{s.name}</span>
            <span className="block text-[0.95rem] text-ink-soft">
              {s.price == null ? "Price on request" : inr(s.price)}
              {s.code && ` · ${s.code}`}
              {s.hidden && <span className="text-rose-700"> · {s.photos.length ? "Hidden" : "Hidden, needs a photo"}</span>}
            </span>
          </span>
        </button>
        {s.stock == null ? (
          <button type="button" className="min-h-11 text-navy-800 underline underline-offset-4 max-sm:ml-17" onClick={() => go({ saree: s.slug })}>
            Count stock
          </button>
        ) : (
          <div className="flex items-center overflow-hidden rounded-full border border-sand-300 max-sm:ml-17" role="group" aria-label={`Stock of ${s.name}`}>
            <button type="button" className={step} disabled={busy || s.stock === 0} onClick={() => change(-1)} aria-label="One less">
              −
            </button>
            <output className={`w-16 text-center text-[0.95rem] ${s.stock === 0 ? "text-rose-700" : ""}`}>{s.stock === 0 ? "Sold out" : `${s.stock} left`}</output>
            <button type="button" className={step} disabled={busy} onClick={() => change(1)} aria-label="One more">
              +
            </button>
          </div>
        )}
      </div>
      {problem && <div className="mt-2"><Problem>{problem}</Problem></div>}
    </li>
  );
}
