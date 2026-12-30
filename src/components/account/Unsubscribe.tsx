"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, messageOf } from "@/lib/shop-api";

/** Asks once before stopping, because mail scanners open every link in an email by themselves. */
export function Unsubscribe() {
  const q = useSearchParams();
  const [state, setState] = useState<"ask" | "done" | string>("ask");
  return (
    <div className="container-saaj min-h-[50vh] pt-12 pb-24">
      <h1 className="max-w-2xl text-[2.25rem] md:text-[3.5rem]">{state === "done" ? <>You won&rsquo;t get more offers</> : "Stop our offer emails?"}</h1>
      <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-soft">{state === "done" ? "It's done. You'll still get messages about orders you place." : "You'll still get messages about orders you place."}</p>
      {state !== "done" && (
        <button type="button" className="btn-primary mt-7" onClick={() => api(`stop-offers?${new URLSearchParams({ c: q.get("c") ?? "", k: q.get("k") ?? "" })}`, { method: "POST" }).then(() => setState("done"), (e) => setState(messageOf(e)))}>
          Yes, stop them
        </button>
      )}
      {state !== "ask" && state !== "done" && <p role="alert" className="field-error !mt-4">{state}</p>}
    </div>
  );
}
