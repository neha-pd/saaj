"use client";

import { useState } from "react";
import { TrackParcel } from "@/components/ui/TrackParcel";
import { CloseIcon } from "@/components/ui/Icons";
import { api } from "@/lib/shop-api";
import type { OrderFull, OrderRow } from "./types";
import { Field, Problem, button, choice, input, inr, useAction, wa } from "./ui";

/** The short steps staff do all day: paid, sent, delivered. Used on the orders list and inside an order. */
type Any = Pick<OrderRow, "number" | "customer" | "due" | "paid" | "payment" | "status" | "courier" | "tracking">;
export const firstName = (o: Pick<OrderRow, "customer">) => o.customer.name.split(" ")[0];
const post = (o: Pick<OrderRow, "number">, action: string, body: unknown) => api<OrderFull>(`admin/orders/${o.number}/${action}`, { body });

export const METHODS = [
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank" },
  { id: "cash", label: "Cash" },
  { id: "other", label: "Other" },
];

/** One tap on how it came in records the whole amount. */
export function PaidStep({ order, onDone, onOther }: { order: Any; onDone: (o: OrderFull) => void; onOther: () => void }) {
  const { busy, problem, run } = useAction();
  return (
    <div className="space-y-3">
      <p>
        Is <strong className="font-medium">{inr(order.due!)}</strong> in SAAJ&rsquo;s account? <span className="text-ink-soft">Check the bank or UPI app, a screenshot isn&rsquo;t proof. Then tap how it came.</span>
      </p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={`${inr(order.due!)} came by`}>
        {METHODS.map((m) => (
          <button key={m.id} type="button" disabled={busy} className={`${choice(false)} !px-1 font-medium text-navy-800`} onClick={() => run(async () => onDone(await post(order, "payments", { amount: order.due, method: m.id, paidBefore: order.paid })))}>
            {m.label}
          </button>
        ))}
      </div>
      <Problem>{problem}</Problem>
      <button type="button" className="min-h-11 text-navy-800 underline underline-offset-4" onClick={onOther}>
        A different amount, or add a reference
      </button>
    </div>
  );
}

const COURIERS = ["India Post", "DTDC", "Blue Dart", "Delhivery", "Professional Couriers"];
const USUAL = "saaj.courier.v1";
const usual = () => {
  try {
    return window.localStorage.getItem(USUAL) ?? "";
  } catch {
    return "";
  }
};

/** Paste anything the courier gave: the number, a link or the whole message. The server reads it. */
export function TrackingStep({ order, onDone }: { order: Any; onDone: (o: OrderFull) => void }) {
  const change = order.status === "shipped";
  const [courier, setCourier] = useState(() => order.courier || usual());
  const [other, setOther] = useState(() => courier !== "" && !COURIERS.includes(courier));
  const { busy, problem, run } = useAction();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const tracking = String(new FormData(e.currentTarget).get("tracking")).trim();
        void run(async () => {
          const o = await post(order, "status", { status: "shipped", tracking, ...(courier.trim() && { courier: courier.trim() }), allowUnpaid: order.payment !== "paid" });
          try {
            if (o.courier) window.localStorage.setItem(USUAL, o.courier);
          } catch {}
          onDone(o);
        });
      }}
    >
      {!order.customer.address && <p className="text-rose-700">The delivery address isn&rsquo;t filled in yet. Open the order to add it.</p>}
      <Field label="Paste the tracking number, link or the courier’s message" hint="Nothing to track? Leave it empty.">
        {(id) => <input id={id} name="tracking" maxLength={600} defaultValue={change ? order.tracking : ""} autoComplete="off" autoCapitalize="characters" autoCorrect="off" className={input} />}
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Courier">
        {COURIERS.map((c) => (
          <button key={c} type="button" aria-pressed={!other && courier === c} className={choice(!other && courier === c)} onClick={() => (setOther(false), setCourier(courier === c ? "" : c))}>
            {c.replace(" Couriers", "")}
          </button>
        ))}
        <button type="button" aria-pressed={other} className={choice(other)} onClick={() => (setOther(!other), setCourier(""))}>
          Other
        </button>
      </div>
      {other && <Field label="Courier’s name">{(id) => <input id={id} value={courier} maxLength={60} onChange={(e) => setCourier(e.target.value)} className={input} />}</Field>}
      <Problem>{problem}</Problem>
      <button className={`${button.primary} w-full`} disabled={busy}>
        {busy ? "Saving…" : change ? "Save the new tracking" : order.payment === "paid" ? "Mark as sent" : `Mark as sent, ${inr(order.due ?? 0)} still due`}
      </button>
    </form>
  );
}

export const deliver = (o: Pick<OrderRow, "number">) => post(o, "status", { status: "delivered", allowUnpaid: true });

export type Done = { what: "paid" | "sent" | "delivered"; order: OrderFull };

/** What just happened, the message to send, the next step, and a way back. */
export function DoneCard({ done, onNext, onUndone, onClose }: { done: Done; onNext: () => void; onUndone: () => void; onClose: () => void }) {
  const { busy, problem, run } = useAction();
  const { order: o, what } = done;
  const name = firstName(o);
  const last = o.payments.at(-1);
  const text = o.messages?.[what];
  const says = { paid: `${inr(last?.amount ?? 0)} received from ${name}`, sent: `Sent to ${name}${o.courier ? ` with ${o.courier}` : ""}`, delivered: `${name} has it` }[what];
  const send = { paid: `Tell ${name} on WhatsApp`, sent: `Send tracking to ${name}`, delivered: "Ask for a photo" }[what];
  const undo = () =>
    run(async () => {
      if (what === "paid") await api(`admin/orders/${o.number}/payments/${last!.id}`, { method: "DELETE" });
      else await post(o, "status", { status: what === "sent" ? "confirmed" : "shipped", allowUnpaid: true });
      onUndone();
    });
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 animate-fade-up rounded-3xl border border-sand-300 bg-white p-4 shadow-2xl shadow-navy-950/25 [animation-duration:250ms] sm:left-auto sm:w-[26rem] sm:p-5 lg:right-6 lg:bottom-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg leading-snug text-navy-800">{says}</p>
          <p className="text-ink-soft">
            {o.number}
            {what === "sent" && o.tracking && `, ${o.tracking}`}
          </p>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="-mt-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-navy-800 hover:bg-rose-50">
          <CloseIcon size={20} />
        </button>
      </div>
      <div className="mt-3 grid gap-2">
        {text && o.customer.phone && (
          <a href={wa(o.customer.phone, text)} target="_blank" rel="noopener noreferrer" className={button.whatsapp}>
            {send}
          </a>
        )}
        {what === "sent" && <TrackParcel courier={o.courier} tracking={o.tracking} link={o.trackingLink} className={button.quiet} label="Check that the link works" />}
        <div className="flex gap-2">
          {what === "paid" && o.payment === "paid" && (o.status === "new" || o.status === "confirmed") && (
            <button type="button" className={`${button.quiet} flex-1`} onClick={onNext}>
              Add tracking now
            </button>
          )}
          <button type="button" className={`${button.danger} ${what === "paid" ? "" : "flex-1"}`} disabled={busy} onClick={undo}>
            Undo
          </button>
        </div>
      </div>
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
    </div>
  );
}
