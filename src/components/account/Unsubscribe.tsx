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
      <h1 className="max-w-xl text-[2.25rem] leading-[1.06] md:text-[3.25rem]">{state === "done" ? <>You won&rsquo;t get <em className="text-rose-600">more offers</em></> : <>Stop our <em className="text-rose-600">offer emails?</em></>}</h1>
      <p className="mt-4 max-w-md leading-relaxed text-ink-soft">{state === "done" ? "It's done. You'll still get messages about orders you place." : "You'll still get messages about orders you place."}</p>
      {state !== "done" && (
        <button type="button" className="btn-primary mt-7" onClick={() => api(`stop-offers?${new URLSearchParams({ c: q.get("c") ?? "", k: q.get("k") ?? "" })}`, { method: "POST" }).then(() => setState("done"), (e) => setState(messageOf(e)))}>
          Yes, stop them
        </button>
      )}
      {state !== "ask" && state !== "done" && <p role="alert" className="mt-4 text-rose-700">{state}</p>}
    </div>
  );
}
