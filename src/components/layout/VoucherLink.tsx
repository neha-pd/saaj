"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";
import { SHOP_ON, api, messageOf } from "@/lib/shop-api";
import { dateRange } from "@/lib/site-content";
import { saveCode } from "@/lib/voucher";

type Found = { title: string; code: string; endsOn: string };

/** Someone opened a voucher's link: keep the code for checkout and say what it is worth. */
export function VoucherLink() {
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("code")?.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
    if (!code || !SHOP_ON) return;
    // Out of the address, so sharing the page doesn't share the voucher.
    url.searchParams.delete("code");
    window.history.replaceState(window.history.state, "", url);
    api<Found>("offer-look", { body: { code } }).then(
      (f) => (saveCode(f.code), setFound(f)),
      (e) => (saveCode(""), setProblem(messageOf(e))),
    );
  }, []);
  if (!found && !problem) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md animate-fade-up items-start gap-3 rounded-xl bg-navy-800 p-4 pr-2 text-white shadow-[0_18px_44px_rgb(8_20_37/0.4)] min-[900px]:bottom-6">
      <div className="min-w-0 flex-1 leading-snug">
        {found ? (
          <>
            <p className="font-display text-[1.45rem] leading-tight text-sun">{found.title}</p>
            <p className="mt-1.5">Your code <b>{found.code}</b> is saved. It comes off when you order{found.endsOn && `, until ${dateRange({ startsOn: found.endsOn, endsOn: found.endsOn })}`}.</p>
          </>
        ) : (
          <p className="py-2 font-semibold">{problem}</p>
        )}
      </div>
      <button type="button" aria-label="Close" onClick={() => (setFound(null), setProblem(null))} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/15">
        <CloseIcon size={20} />
      </button>
    </div>
  );
}
