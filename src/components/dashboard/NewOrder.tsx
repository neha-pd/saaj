"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/shop-api";
import { go } from "./Dashboard";
import { useDesk } from "./desk";
import { CustomerFields } from "./OrderDetail";
import type { OrderFull, Saree } from "./types";
import { Field, Pic, Problem, button, input, inr, textButton, useAction } from "./ui";

type Line = { slug: string; qty: number; price: string };

/** For orders that come by Instagram, WhatsApp or at a stall, so every order is in one place. */
export function NewOrder() {
  const { changed, say } = useDesk();
  const [sarees, setSarees] = useState<Saree[] | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const { busy, problem, run } = useAction();
  const key = useRef<string | null>(null);

  useEffect(() => void api<Saree[]>("admin/sarees").then(setSarees, () => setSarees([])), []);

  const set = (i: number, change: Partial<Line>) => setLines((all) => all.map((l, n) => (n === i ? { ...l, ...change } : l)));
  const left = (s: Saree) => (s.stock === 0 ? " (sold out)" : s.stock != null ? ` (${s.stock} left)` : "");

  return (
    <div className="space-y-6 p-5 pb-10 sm:p-6 sm:pb-10">
      <header className="pr-12">
        <h2 className="text-[2rem]">Add an order</h2>
        <p className="mt-1.5 leading-snug text-ink-soft">From a stall, WhatsApp or Instagram. The pieces come out of stock.</p>
      </header>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          const customer = Object.fromEntries(new FormData(e.currentTarget));
          key.current ??= crypto.randomUUID();
          void run(async () => {
            const order = await api<OrderFull>("admin/orders", {
              body: { ...customer, key: key.current, items: lines.map((l) => ({ slug: l.slug, qty: l.qty, ...(l.price && { price: Math.round(Number(l.price)) }) })) },
            });
            changed();
            say(`${order.customer.name}'s order is ${order.number}`);
            go({ add: null, order: order.number }, true);
          });
        }}
      >
        <div className="space-y-4">
            {lines.map((l, i) => {
              const saree = sarees?.find((s) => s.slug === l.slug);
              return (
                <div key={l.slug} className="space-y-3 rounded-xl bg-ivory-100 p-3.5">
                  <div className="grid grid-cols-[3.2rem_minmax(0,1fr)_auto] items-center gap-3 leading-snug font-semibold">
                    <Pic src={saree?.photos[0]?.src} className="h-[4.1rem] w-[3.2rem] rounded-md object-cover object-top" />
                    <p>{saree?.name}</p>
                    <button type="button" className={textButton} onClick={() => setLines((all) => all.filter((_, n) => n !== i))}>
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Quantity">
                      {(id) => <input id={id} type="number" inputMode="numeric" min={1} max={Math.min(10, saree?.stock ?? 10)} required value={l.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} className={input} />}
                    </Field>
                    <Field label="Price for one (₹)">
                      {(id) => <input id={id} type="number" inputMode="numeric" min={1} step={1} value={l.price} placeholder={saree?.price == null ? "Not set" : String(saree.price)} onChange={(e) => set(i, { price: e.target.value })} className={input} />}
                    </Field>
                  </div>
                </div>
              );
            })}
            <Field label={lines.length ? "Add another saree" : "Choose a saree"}>
              {(id) => (
                <select id={id} value="" onChange={(e) => e.target.value && setLines((all) => [...all, { slug: e.target.value, qty: 1, price: "" }])} className={input} disabled={!sarees}>
                  <option value="">{sarees ? "Choose" : "Loading…"}</option>
                  {sarees
                    ?.filter((s) => !lines.some((l) => l.slug === s.slug))
                    .map((s) => (
                      <option key={s.slug} value={s.slug} disabled={s.stock === 0}>
                        {s.name}
                        {s.price != null && `, ${inr(s.price)}`}
                        {left(s)}
                      </option>
                    ))}
                </select>
              )}
            </Field>
        </div>
        <section className="space-y-4 border-t border-sand-300 pt-5">
            <h3 className="text-[1.3rem]">Customer</h3>
            <CustomerFields />
            <Field label="Note (optional)">{(id) => <textarea id={id} name="note" rows={2} maxLength={600} className={input} />}</Field>
        </section>
        <Problem>{problem}</Problem>
        <button className={`${button.primary} w-full`} disabled={busy || !lines.length}>
          Save order
        </button>
      </form>
    </div>
  );
}
