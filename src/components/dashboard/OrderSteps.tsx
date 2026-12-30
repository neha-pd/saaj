"use client";

import { useEffect, useState } from "react";
import { TrackParcel } from "@/components/ui/TrackParcel";
import { CloseIcon } from "@/components/ui/Icons";
import { Overlay } from "@/components/ui/Overlay";
import { api, messageOf } from "@/lib/shop-api";
// The same reader the server uses, so what staff see here is what gets saved.
import { readTracking } from "../../../server/src/couriers";
import type { OrderFull, OrderRow, OrderState, Settings } from "./types";
import { Field, Problem, button, choice, input, inr, textButton, useAction, wa } from "./ui";

/** The short steps staff do all day: the total, the money, the parcel, delivered. Used on Today, on the board and from inside an order. */
export type Any = Pick<OrderRow, "id" | "number" | "customer" | "due" | "paid" | "total" | "payment" | "status" | "courier" | "tracking"> & Partial<Pick<OrderFull, "shipping" | "discount">>;
export type StepKind = "total" | "paid" | "tracking";
export const firstName = (o: Pick<OrderRow, "customer">) => o.customer.name.split(" ")[0];
const post = (o: Pick<OrderRow, "number">, action: string, body: unknown) => api<OrderFull>(`admin/orders/${o.number}/${action}`, { body });
const whole = (v: string) => (v.trim() === "" ? 0 : Math.max(0, Math.round(Number(v)) || 0));

export const METHODS = [
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank" },
  { id: "cash", label: "Cash" },
  { id: "other", label: "Other" },
];

/* ------------------------------------------------------------- the four lanes */

export const LANES = [
  { id: "new", queue: "new", label: "New", colour: "var(--blush)", empty: "No new orders right now." },
  { id: "collect", queue: "collect", label: "To collect", colour: "var(--sun)", empty: "Nothing to collect." },
  { id: "pack", queue: "ship", label: "To pack", colour: "var(--coral)", empty: "Nothing to pack. Orders come here once they are paid." },
  { id: "sent", queue: "shipped", label: "On the way", colour: "var(--blue)", empty: "No parcels on the way." },
] as const;
export type LaneId = (typeof LANES)[number]["id"];

/** Where an order belongs. Money comes first: a parcel that went out unpaid waits in To collect. */
export function laneOf(o: Pick<OrderRow, "status" | "payment">): LaneId | "done" | "cancelled" {
  if (o.status === "cancelled") return "cancelled";
  if (o.payment !== "paid") return o.status === "new" ? "new" : "collect";
  if (o.status === "shipped") return "sent";
  return o.status === "delivered" ? "done" : "pack";
}

/** The one thing to do next, in the words on its button. */
export const NEXT: Record<LaneId, { label: string; step: StepKind | "delivered" }> = {
  new: { label: "Send the total", step: "total" },
  collect: { label: "Money came", step: "paid" },
  pack: { label: "Pack and send", step: "tracking" },
  sent: { label: "Delivered", step: "delivered" },
};

/* ------------------------------------------------------------ send the total */

/** The server's own message, with the delivery and discount being typed now. */
function withAmounts(text: string, o: OrderFull, shipping: number, discount: number) {
  const total = Math.max(0, (o.itemsTotal ?? 0) + shipping - discount);
  const lines = text.split("\n").filter((l) => !/^(Shipping|Discount|Total|Still to pay): /.test(l));
  const last = lines.findLastIndex((l) => /^\d+\. /.test(l));
  lines.splice(last + 1, 0, `Shipping: ${shipping ? inr(shipping) : "free"}`, ...(discount ? [`Discount: − ${inr(discount)}`] : []), `Total: ${inr(total)}`);
  const paid = lines.findIndex((l) => l.startsWith("Already paid: "));
  if (paid >= 0) lines.splice(paid + 1, 0, `Still to pay: ${inr(Math.max(0, total - o.paid))}`);
  return lines.join("\n");
}

export function PriceForm({ order, onDone }: { order: OrderFull; onDone: (o: OrderFull) => void }) {
  const { busy, problem, run } = useAction();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const prices = order.items.filter((i) => i.price == null).map((i) => ({ itemId: i.id, price: whole(String(form.get(`p${i.id}`))) }));
        void run(async () => onDone(await post(order, "amounts", { prices })));
      }}
    >
      <p>Set the price first. Then the total can go out.</p>
      {order.items
        .filter((i) => i.price == null)
        .map((i) => (
          <Field key={i.id} label={`${i.name}, price for one (₹)`}>
            {(id) => <input id={id} name={`p${i.id}`} type="number" inputMode="numeric" min={1} step={1} required className={input} />}
          </Field>
        ))}
      <Problem>{problem}</Problem>
      <button className={`${button.primary} w-full`} disabled={busy}>
        Save price
      </button>
    </form>
  );
}

function TotalStep({ order: row, onDone }: { order: Any; onDone: (o: OrderFull, before: OrderFull) => void }) {
  const [order, setOrder] = useState<OrderFull | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [typed, setTyped] = useState<{ shipping: string; discount: string } | null>(null);
  const { busy, problem, run } = useAction();
  useEffect(() => {
    let live = true;
    api<OrderFull>(`admin/orders/${row.number}`).then((o) => live && setOrder(o), (e) => live && setFailed(messageOf(e)));
    api<Settings>("admin/settings").then((s) => live && setSettings(s), () => {});
    return () => void (live = false);
  }, [row.number]);

  if (failed) return <Problem>{failed}</Problem>;
  if (!order) return <p className="py-8 text-center text-ink-soft" role="status">Opening…</p>;
  if (order.payment === "price_needed") return <PriceForm order={order} onDone={setOrder} />;

  const now = typed ?? { shipping: order.shipping ? String(order.shipping) : "", discount: order.discount ? String(order.discount) : "" };
  const [shipping, discount] = [whole(now.shipping), whole(now.discount)];
  const text = order.messages?.ask ? withAmounts(order.messages.ask, order, shipping, discount) : "";
  const save = (open: boolean) => {
    // Opened on the tap itself, or the browser would block it. It gets its address once the total is saved.
    const tab = open ? window.open("", "_blank") : null;
    void run(async () => {
      try {
        let o = await post(order, "amounts", { shipping, discount });
        if (o.status === "new") o = await post(order, "status", { status: "confirmed" });
        if (tab) tab.location.href = wa(o.customer.phone, o.messages?.ask ?? text);
        onDone(o, order);
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      {order.customerNote && (
        <p className="dh-hint">
          {order.source === "website" ? `${firstName(order)} asks` : "Note"}: {order.customerNote}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Delivery (₹)">
          {(id) => <input id={id} type="number" inputMode="numeric" min={0} step={1} placeholder="Free" value={now.shipping} onChange={(e) => setTyped({ ...now, shipping: e.target.value })} className={input} />}
        </Field>
        <Field label="Discount (₹)">
          {(id) => <input id={id} type="number" inputMode="numeric" min={0} step={1} placeholder="None" value={now.discount} onChange={(e) => setTyped({ ...now, discount: e.target.value })} className={input} />}
        </Field>
      </div>
      <div className="dh-bubble max-h-[38dvh] overflow-y-auto break-words" aria-label="The message">
        {text}
      </div>
      {settings && !settings.payDetails && <p className="text-[0.95rem] leading-snug text-ink-soft">How to pay isn&rsquo;t in this message yet. Save it once in Settings and it goes into every total.</p>}
      <Problem>{problem}</Problem>
      <button className={`${button.primary} w-full`} disabled={busy}>
        {busy ? "Saving…" : "Open WhatsApp"}
      </button>
      <button type="button" className={`${textButton} w-full justify-center`} disabled={busy} onClick={() => save(false)}>
        {firstName(order)} already knows the total
      </button>
    </form>
  );
}

/* ----------------------------------------------------------------- the money */

export function PaidStep({ order, onDone }: { order: Any; onDone: (o: OrderFull) => void }) {
  const [method, setMethod] = useState("upi");
  const [amount, setAmount] = useState(String(order.due ?? ""));
  const [remind, setRemind] = useState<string | null>(null);
  const { busy, problem, run } = useAction();
  useEffect(() => {
    let live = true;
    api<OrderFull>(`admin/orders/${order.number}`).then((o) => live && setRemind(o.messages?.ask ?? null), () => {});
    return () => void (live = false);
  }, [order.number]);
  const value = whole(amount);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const reference = String(new FormData(e.currentTarget).get("reference")).trim();
        void run(async () => onDone(await post(order, "payments", { amount: value, method, reference, paidBefore: order.paid })));
      }}
    >
      <p className="dh-hint">Check the bank or UPI app first. A screenshot isn&rsquo;t proof.</p>
      <div className="dh-ways grid-cols-4" role="group" aria-label="It came by">
        {METHODS.map((m) => (
          <button key={m.id} type="button" aria-pressed={method === m.id} onClick={() => setMethod(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (₹)">
          {(id) => <input id={id} type="number" inputMode="numeric" min={1} max={order.due ?? undefined} step={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className={input} />}
        </Field>
        <Field label="Reference (optional)">{(id) => <input id={id} name="reference" maxLength={100} autoComplete="off" className={input} />}</Field>
      </div>
      <Problem>{problem}</Problem>
      <button className={`${button.primary} w-full`} disabled={busy}>
        {busy ? "Saving…" : value > 0 ? `Yes, ${inr(value)} came` : "Yes, it came"}
      </button>
      {remind && order.customer.phone && (
        <a href={wa(order.customer.phone, remind)} target="_blank" rel="noopener noreferrer" className={`${textButton} w-full justify-center`}>
          Not yet, remind {firstName(order)} on WhatsApp
        </a>
      )}
    </form>
  );
}

/* ---------------------------------------------------------------- the parcel */

const COURIERS = ["India Post", "DTDC", "Blue Dart", "Delhivery", "Professional Couriers"];
const USUAL = "saaj.courier.v1";
const usual = () => {
  try {
    return window.localStorage.getItem(USUAL) ?? "";
  } catch {
    return "";
  }
};

/** Paste anything the courier gave: the number, a link or the whole message. */
export function TrackingStep({ order, onDone }: { order: Any; onDone: (o: OrderFull) => void }) {
  const change = order.status === "shipped" || order.status === "delivered";
  const [text, setText] = useState(change ? order.tracking : "");
  const [courier, setCourier] = useState(() => order.courier || usual());
  const [other, setOther] = useState(() => courier !== "" && !COURIERS.includes(courier));
  const { busy, problem, run } = useAction();
  const read = /\d/.test(text) && text.trim().length > 4 ? readTracking(text, courier) : null;
  /** The courier's own name in the message wins over the one tapped here, as on the server. */
  const picked = read?.courier || courier;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const o = await post(order, "status", { status: order.status === "delivered" ? "delivered" : "shipped", tracking: text.trim(), ...(courier.trim() && { courier: courier.trim() }), allowUnpaid: order.payment !== "paid" });
          try {
            if (o.courier) window.localStorage.setItem(USUAL, o.courier);
          } catch {}
          onDone(o);
        });
      }}
    >
      {order.customer.address ? (
        <address className="rounded-lg bg-ivory-100 px-4 pt-3 pb-2.5 leading-snug not-italic">
          {order.customer.name}, {order.customer.address}, {[order.customer.city, order.customer.pincode].filter(Boolean).join(" ")}
        </address>
      ) : (
        <Problem>The delivery address isn&rsquo;t filled in yet. Open the order to add it.</Problem>
      )}
      <Field label="Tracking" hint="Paste the number, the link or the courier’s whole message. Nothing to track? Leave it empty.">
        {(id) => <textarea id={id} rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} className={input} />}
      </Field>
      <div aria-live="polite" className="empty:hidden">
        {read?.tracking && (
          <p className="dh-found break-words">
            {read.courier ? `${read.courier}, ` : ""}number {read.tracking}
          </p>
        )}
      </div>
      <div>
        <p className="field-label" id={`courier-${order.number}`}>
          Courier
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`courier-${order.number}`}>
          {COURIERS.map((c) => (
            <button key={c} type="button" aria-pressed={!other && picked === c} className={choice(!other && picked === c)} onClick={() => (setOther(false), setCourier(courier === c ? "" : c))}>
              {c.replace(" Couriers", "")}
            </button>
          ))}
          <button type="button" aria-pressed={other} className={choice(other)} onClick={() => (setOther(!other), setCourier(""))}>
            Other
          </button>
        </div>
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

/** One step in its own window, over the board or Today. */
export function StepWindow({ step, onClose, onDone }: { step: { order: Any; what: StepKind } | null; onClose: () => void; onDone: (what: Done["what"], order: OrderFull, before: Any) => void }) {
  const o = step?.order;
  const title = !step ? "" : { total: "Send the total", paid: "Did the money come?", tracking: o!.status === "shipped" ? "Change the tracking" : "Send the parcel" }[step.what];
  return (
    <Overlay open={Boolean(step)} onClose={onClose} label={title} className="!max-w-[33rem]">
      {step && o && (
        <div className="space-y-5 p-5 pb-6 sm:p-6">
          <header className="pr-12">
            <h2 className="text-[1.9rem]">{title}</h2>
            <p className="mt-1.5 leading-snug text-ink-soft">
              {[o.customer.name, o.customer.city, step.what === "paid" && o.due != null ? inr(o.due) : o.number].filter(Boolean).join(", ")}
            </p>
          </header>
          {step.what === "total" && <TotalStep order={o} onDone={(x, before) => onDone("total", x, before)} />}
          {step.what === "paid" && <PaidStep order={o} onDone={(x) => onDone("paid", x, o)} />}
          {step.what === "tracking" && <TrackingStep order={o} onDone={(x) => onDone("sent", x, o)} />}
        </div>
      )}
    </Overlay>
  );
}

/* ------------------------------------------------------- what just happened */

export type Done = { what: "total" | "paid" | "sent" | "delivered"; order: OrderFull; /** The order as it was, for Undo. */ before: Any };

/** What just happened, the message to send, the next step, and a way back. */
export function DoneCard({ done, onNext, onUndone, onSee, onClose }: { done: Done; onNext: (order: OrderFull) => void; onUndone: () => void; onSee: () => void; onClose: () => void }) {
  const { busy, problem, run } = useAction();
  const { order: o, what, before } = done;
  const name = firstName(o);
  const last = o.payments.at(-1);
  const text = o.messages?.[what === "total" ? "ask" : what];
  const moved = what === "sent" && before.status === "shipped";
  const says = {
    total: `The total for ${name} is ${inr(o.total ?? 0)}`,
    paid: `${inr(last?.amount ?? 0)} came from ${name}${(o.due ?? 0) > 0 ? `, ${inr(o.due!)} still to come` : ""}`,
    sent: moved ? "The tracking is changed" : `Sent to ${name}${o.courier ? ` with ${o.courier}` : ""}`,
    delivered: `${name} has it`,
  }[what];
  const send = { total: "Open the message again", paid: `Tell ${name} it arrived`, sent: `Send tracking to ${name}`, delivered: "Ask for a photo" }[what];
  const back = (status: OrderState, more: object = {}) => post(o, "status", { status, allowUnpaid: true, ...more });
  const undo = () =>
    run(async () => {
      if (what === "paid") {
        await api(`admin/orders/${o.number}/payments/${last!.id}`, { method: "DELETE" });
        if (before.status === "new" && o.status !== "new") await back("new");
      } else if (what === "sent") await back(before.status, { tracking: before.tracking, courier: before.courier });
      else {
        if (what === "total") await post(o, "amounts", { shipping: before.shipping ?? null, discount: before.discount ?? 0 });
        await back(before.status);
      }
      onUndone();
    });
  const canUndo = what !== "total" || before.status === "new";
  const pack = what === "paid" && laneOf(o) === "pack";
  const line = "min-h-12 rounded-lg px-4 pt-0.5 font-bold transition-colors disabled:opacity-50";
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-50 animate-fade-up rounded-2xl bg-navy-800 p-4 text-white shadow-2xl shadow-navy-950/40 [animation-duration:250ms] sm:left-auto sm:w-[27rem] min-[800px]:right-6 min-[800px]:bottom-6 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="pt-1">
          <p className="text-[1.3rem] leading-tight font-bold">{says}</p>
          <button type="button" className="min-h-9 pt-1 text-white/80 underline underline-offset-4 hover:text-white" onClick={onSee}>
            {o.number}
            {what === "sent" && o.tracking && `, ${o.tracking}`}
          </button>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="-mt-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/15">
          <CloseIcon size={20} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {text && o.customer.phone && (
          <a href={wa(o.customer.phone, text)} target="_blank" rel="noopener noreferrer" className={`${line} inline-flex flex-1 items-center justify-center bg-[#1f7a4d] whitespace-nowrap hover:bg-[#17603c]`}>
            {send}
          </a>
        )}
        {pack && (
          <button type="button" className={`${line} flex-1 bg-white whitespace-nowrap text-navy-800 hover:bg-navy-100`} onClick={() => onNext(o)}>
            Pack and send
          </button>
        )}
        {canUndo && (
          <button type="button" className={`${line} bg-sun text-navy-800 hover:bg-gold-300`} disabled={busy} onClick={undo}>
            Undo
          </button>
        )}
      </div>
      {what === "sent" && (
        <div className="mt-2 empty:hidden [&_span]:!text-white/80">
          <TrackParcel courier={o.courier} tracking={o.tracking} link={o.trackingLink} className="inline-flex min-h-11 items-center underline underline-offset-4" label="Check that the link works" />
        </div>
      )}
      <div className="mt-3 empty:hidden">
        <Problem>{problem}</Problem>
      </div>
    </div>
  );
}
