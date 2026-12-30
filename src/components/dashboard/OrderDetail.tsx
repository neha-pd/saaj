"use client";

import { useCallback, useEffect, useState } from "react";
import { STATES } from "@/lib/india";
import { api, messageOf } from "@/lib/shop-api";
import { TrackParcel } from "@/components/ui/TrackParcel";
import { useDesk } from "./desk";
import { METHODS, NEXT, PriceForm, firstName, laneOf, type LaneId } from "./OrderSteps";
import type { Customer, OrderFull } from "./types";
import { ConfirmButton, CopyButton, Field, Pic, Problem, Standing, ago, button, input, inr, textButton, useAction, wa, when } from "./ui";

const methodName = (id: string) => METHODS.find((m) => m.id === id)?.label ?? id;
const whole = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : Math.round(Number(v)));

type Send = (action: string, body: unknown, method?: "POST" | "DELETE") => Promise<void>;

/** Everything about one order, opened at the side of the page. The day's steps open in their own window. */
export function OrderDetail({ number, version }: { number: string; version: number }) {
  const { changed } = useDesk();
  const [order, setOrder] = useState<OrderFull | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    api<OrderFull>(`admin/orders/${number}`, { signal: stop.signal }).then(setOrder, (e) => stop.signal.aborted || setProblem(messageOf(e)));
    return () => stop.abort();
  }, [number, version]);

  const show = useCallback((o: OrderFull) => (setOrder(o), changed()), [changed]);
  const send: Send = useCallback(
    async (action, body, method = "POST") => show(await api<OrderFull>(`admin/orders/${number}/${action}`, { method, body })),
    [number, show],
  );

  if (problem) return <div className="p-6 pt-20"><Problem>{problem}</Problem></div>;
  if (!order) return <p className="grid min-h-60 place-items-center text-ink-soft" role="status">Opening {number}…</p>;

  const { customer: c } = order;
  const link = `${window.location.origin}/order/?id=${order.id}`;
  const past = order.pastOrders;
  return (
    <article className="grid gap-6 p-5 pb-10 sm:p-6 sm:pb-10" aria-labelledby="order-title">
      <header className="pr-12">
        <h2 id="order-title" className="text-[2rem] break-words">
          {c.name}
        </h2>
        <p className="mt-1.5 leading-snug text-ink-soft">
          {order.number}, {ago(order.createdAt)}, {order.source === "website" ? "from the website" : "added by the team"}. {past === 0 ? "First order." : `Ordered ${past === 1 ? "once" : `${past} times`} before.`}
        </p>
      </header>

      <Path order={order} />
      {order.customerNote && (
        <p className="dh-hint whitespace-pre-line">
          {order.source === "website" ? `${firstName(order)} asks` : "Note"}: {order.customerNote}
        </p>
      )}
      <Next order={order} send={send} show={show} />
      <Items key={`${order.shipping}-${order.discount}-${order.total}`} order={order} send={send} />
      <CustomerPart order={order} link={link} send={send} />
      {order.payments.length > 0 && (
        <Part title="Payments">
          <ul className="space-y-3">
            {order.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-x-3">
                <span>
                  {p.amount < 0 ? "Refund by" : "Came by"} {methodName(p.method)}
                  <span className="block text-[0.95rem] leading-snug text-ink-soft">{[p.reference && `Ref ${p.reference}`, p.recordedBy, when(p.receivedAt)].filter(Boolean).join(", ")}</span>
                </span>
                <b>{p.amount < 0 ? `− ${inr(-p.amount)}` : inr(p.amount)}</b>
                <TakeBack payment={p} send={send} />
              </li>
            ))}
          </ul>
        </Part>
      )}
      <History order={order} send={send} />
      {order.status !== "cancelled" && order.status !== "delivered" && <Cancel order={order} send={send} />}
    </article>
  );
}

/** One part of the order, with a line above it. */
const Part = ({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="border-t border-sand-300 pt-5">
    <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
      <h3 className="text-[1.3rem]">{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

function Path({ order: o }: { order: OrderFull }) {
  if (o.status === "cancelled") return <p><Standing order={o} /></p>;
  const steps = [
    ["Ordered", true],
    ["Total sent", o.status !== "new" || o.payment === "paid"],
    ["Paid", o.payment === "paid"],
    ["Sent", o.status === "shipped" || o.status === "delivered"],
    ["Delivered", o.status === "delivered"],
  ] as const;
  return (
    <ol className="dh-path list-none">
      {steps.map(([label, ok]) => (
        <li key={label}>
          <span className={`block ${ok ? "dh-ok" : ""}`}>
            {label}
            <span className="sr-only">{ok ? ", done" : ", not yet"}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/* -------------------------------------------------- the one thing to do next */

function Next({ order: o, send, show }: { order: OrderFull; send: Send; show: (o: OrderFull) => void }) {
  const desk = useDesk();
  const { customer: c, messages: say = {} } = o;
  const lane = laneOf(o);
  const name = firstName(o);
  if (lane === "cancelled") return o.paid > 0 ? <Refund order={o} send={send} /> : null;
  if (o.payment === "price_needed") return <div className="rounded-xl bg-blush p-4"><PriceForm order={o} onDone={show} /></div>;

  const message = (text: string | undefined, label: string) =>
    text && c.phone ? (
      <a href={wa(c.phone, text)} target="_blank" rel="noopener noreferrer" className={button.whatsapp}>
        {label}
      </a>
    ) : null;
  const out = o.status === "shipped" || o.status === "delivered";
  return (
    <div className="grid gap-2.5">
      {lane !== "done" && (
        <button type="button" className={`${button.primary} min-h-14 text-[1.15rem]`} onClick={() => desk.step(o, NEXT[lane as LaneId].step)}>
          {NEXT[lane as LaneId].label}
        </button>
      )}
      {lane === "collect" && message(say.ask, "Send the total again")}
      {lane === "collect" && o.status === "shipped" && (
        <button type="button" className={button.quiet} onClick={() => desk.step(o, "delivered")}>
          Delivered, not paid yet
        </button>
      )}
      {lane === "pack" && message(say.paid, `Tell ${name} the money came`)}
      {out && o.tracking && (
        <p className="dh-found break-words select-all">
          {o.courier && `${o.courier}, `}
          {o.tracking}
        </p>
      )}
      {o.status === "shipped" && message(say.sent, `Send the tracking to ${name}`)}
      {o.status === "delivered" && message(say.delivered, "Ask for a photo")}
      {out && <TrackParcel courier={o.courier} tracking={o.tracking} link={o.trackingLink} className={button.quiet} />}
      <div className="flex flex-wrap gap-x-6 empty:hidden">
        {lane === "new" && (
          <button type="button" className={textButton} onClick={() => desk.step(o, "paid")}>
            The money already came
          </button>
        )}
        {(lane === "new" || lane === "collect") && !out && (
          <button type="button" className={textButton} onClick={() => desk.step(o, "tracking")}>
            Send it before it&rsquo;s paid
          </button>
        )}
        {o.status === "shipped" && (
          <button type="button" className={textButton} onClick={() => desk.step(o, "tracking")}>
            {o.tracking ? "Change the tracking" : "Add the tracking"}
          </button>
        )}
      </div>
    </div>
  );
}

function Refund({ order, send }: { order: OrderFull; send: Send }) {
  const { busy, problem, run } = useAction();
  const [method, setMethod] = useState(order.payments.at(-1)?.method ?? "upi");
  return (
    <form
      className="space-y-4 rounded-xl bg-blush p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void run(() => send("payments", { amount: -(whole(form.get("amount")) ?? 0), method, reference: form.get("reference"), paidBefore: order.paid }));
      }}
    >
      <div>
        <h3 className="text-[1.3rem]">Refund {inr(order.paid)}</h3>
        <p className="mt-1">Send the money back first, then record it here.</p>
      </div>
      <div className="dh-ways grid-cols-4" role="group" aria-label="Sent by">
        {METHODS.map((m) => (
          <button key={m.id} type="button" aria-pressed={method === m.id} onClick={() => setMethod(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (₹)">{(id) => <input id={id} name="amount" type="number" inputMode="numeric" min={1} max={order.paid} step={1} required defaultValue={order.paid} className={input} />}</Field>
        <Field label="Reference (optional)">{(id) => <input id={id} name="reference" maxLength={100} autoComplete="off" className={input} />}</Field>
      </div>
      <Problem>{problem}</Problem>
      <button className={`${button.primary} w-full`} disabled={busy}>
        Record the refund
      </button>
    </form>
  );
}

function TakeBack({ payment, send }: { payment: OrderFull["payments"][number]; send: Send }) {
  const { busy, problem, run } = useAction();
  return (
    <div className="-ml-5 w-full has-[[role=group]]:ml-0">
      <ConfirmButton
        label="Recorded by mistake?"
        ask={`Take back this ${inr(Math.abs(payment.amount))}? The order shows it as not ${payment.amount < 0 ? "refunded" : "paid"} again. The history keeps a line about it.`}
        yes="Take it back"
        disabled={busy}
        onYes={() => void run(() => send(`payments/${payment.id}`, undefined, "DELETE"))}
      />
      <Problem>{problem}</Problem>
    </div>
  );
}

/* ----------------------------------------------------------- order contents */

function Items({ order, send }: { order: OrderFull; send: Send }) {
  const { busy, problem, run } = useAction();
  const [editing, setEditing] = useState(false);
  const locked = order.status === "cancelled";
  return (
    <Part
      title="Sarees and total"
      action={
        !locked && !editing && order.payment !== "price_needed" ? (
          <button type="button" className={textButton} onClick={() => setEditing(true)}>
            Change amounts
          </button>
        ) : undefined
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(() =>
            send("amounts", {
              shipping: whole(form.get("shipping")),
              discount: whole(form.get("discount")) ?? 0,
              prices: order.items.flatMap((i) => (whole(form.get(`p${i.id}`)) == null ? [] : [{ itemId: i.id, price: whole(form.get(`p${i.id}`)) }])),
            }),
          ).then((ok) => ok && setEditing(false));
        }}
      >
        <ul className="grid gap-3">
          {order.items.map((i) => (
            <li key={i.id} className="dh-it">
              <Pic src={i.photo} className="h-24 w-[4.6rem] rounded-[7px]" />
              <span className="min-w-0">
                {i.name}
                {(i.colour || i.qty > 1) && <span className="block text-[0.95rem] font-normal text-ink-soft">{[i.colour, i.qty > 1 && `${i.qty} pieces${i.price == null ? "" : ` at ${inr(i.price)}`}`].filter(Boolean).join(", ")}</span>}
              </span>
              {editing ? (
                <Field label="Price of one (₹)">{(id) => <input id={id} name={`p${i.id}`} aria-label={`Price of one ${i.name}`} type="number" inputMode="numeric" min={1} step={1} required defaultValue={i.price ?? ""} className={`${input} !w-32`} />}</Field>
              ) : (
                <b>{i.price == null ? "No price" : inr(i.price * i.qty)}</b>
              )}
            </li>
          ))}
        </ul>
        {editing ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Delivery (₹)">{(id) => <input id={id} name="shipping" type="number" inputMode="numeric" min={0} step={1} defaultValue={order.shipping ?? ""} className={input} />}</Field>
              <Field label="Discount (₹)">{(id) => <input id={id} name="discount" type="number" inputMode="numeric" min={0} step={1} defaultValue={order.discount || ""} className={input} />}</Field>
            </div>
            <Problem>{problem}</Problem>
            <div className="flex gap-2">
              <button className={`${button.primary} flex-1`} disabled={busy}>
                Save amounts
              </button>
              <button type="button" className={button.quiet} onClick={() => setEditing(false)}>
                Don&rsquo;t change
              </button>
            </div>
          </div>
        ) : (
          <dl className="mt-4 space-y-1.5 border-t border-sand-300 pt-3">
            <Line label="Delivery" value={order.shipping == null ? "Not set yet" : order.shipping === 0 ? "Free" : inr(order.shipping)} />
            {order.discount > 0 && <Line label={order.offerCode ? `Discount (${order.offerCode})` : "Discount"} value={`− ${inr(order.discount)}`} />}
            <Line label="Total" value={order.total == null ? "Needs a price" : inr(order.total)} strong />
            {order.paid !== 0 && <Line label="Paid" value={inr(order.paid)} />}
            {order.paid > 0 && (order.due ?? 0) > 0 && order.status !== "cancelled" && <Line label="Still to come" value={inr(order.due!)} />}
            {order.due != null && order.due < 0 && order.status !== "cancelled" && <Line label="Paid too much" value={inr(-order.due)} strong />}
          </dl>
        )}
      </form>
    </Part>
  );
}

const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between ${strong ? "text-[1.35rem] font-bold text-navy-800" : ""}`}>
    <dt className={strong ? "" : "text-ink-soft"}>{label}</dt>
    <dd>{value}</dd>
  </div>
);

function CustomerPart({ order, link, send }: { order: OrderFull; link: string; send: Send }) {
  const { customer: c } = order;
  const { busy, problem, run } = useAction();
  const [editing, setEditing] = useState(false);
  const label = [c.name, c.address, [c.city, c.state].filter(Boolean).join(", ") + (c.pincode ? ` ${c.pincode}` : ""), `Phone ${c.phone}`].filter((x) => x.trim()).join("\n");

  if (editing) {
    return (
      <Part title="Customer">
        <CustomerForm
          customer={c}
          busy={busy}
          problem={problem}
          onCancel={() => setEditing(false)}
          onSave={(next) => void run(() => send("customer", next)).then((ok) => ok && setEditing(false))}
        />
      </Part>
    );
  }
  return (
    <Part
      title="Customer"
      action={
        <button type="button" className={textButton} onClick={() => setEditing(true)}>
          Change
        </button>
      }
    >
      <address className="whitespace-pre-line break-words not-italic">{label}</address>
      {!c.address && <p className="field-error">No address yet.</p>}
      {c.email && <p className="mt-1 break-all text-ink-soft">{c.email}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2 [&_.btn-outline]:!px-3">
        <CopyButton text={label} label="Copy address" />
        <a href={`tel:+91${c.phone}`} className={button.quiet}>
          Call
        </a>
        <a href={wa(c.phone, `Hello ${c.name.split(" ")[0]}! This is SAAJ, about your order ${order.number}.`)} target="_blank" rel="noopener noreferrer" className={button.quiet}>
          WhatsApp
        </a>
        <CopyButton text={link} label="Copy order link" />
      </div>
    </Part>
  );
}

export function CustomerFields({ customer: c }: { customer?: Customer }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">{(id) => <input id={id} name="name" required maxLength={100} defaultValue={c?.name} className={input} />}</Field>
        <Field label="WhatsApp number">{(id) => <input id={id} name="phone" type="tel" required defaultValue={c?.phone} className={input} />}</Field>
      </div>
      <Field label="House, street and area">{(id) => <textarea id={id} name="address" rows={2} maxLength={400} defaultValue={c?.address} className={input} />}</Field>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label="PIN code">{(id) => <input id={id} name="pincode" inputMode="numeric" maxLength={6} defaultValue={c?.pincode} className={input} />}</Field>
        <Field label="City">{(id) => <input id={id} name="city" maxLength={80} defaultValue={c?.city} className={input} />}</Field>
        <div className="col-span-2">
        <Field label="State">
          {(id) => (
            <select id={id} name="state" defaultValue={c?.state ?? ""} className={input}>
              <option value="">Choose</option>
              {STATES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </Field>
        </div>
      </div>
      <Field label="Email (optional)">{(id) => <input id={id} name="email" type="email" defaultValue={c?.email} className={input} />}</Field>
    </>
  );
}

function CustomerForm({ customer, busy, problem, onSave, onCancel }: { customer: Customer; busy: boolean; problem: string | null; onSave: (c: unknown) => void; onCancel: () => void }) {
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      <CustomerFields customer={customer} />
      <Problem>{problem}</Problem>
      <div className="flex gap-2">
        <button className={`${button.primary} flex-1`} disabled={busy}>
          Save details
        </button>
        <button type="button" className={button.quiet} onClick={onCancel}>
          Don&rsquo;t change
        </button>
      </div>
    </form>
  );
}

function History({ order, send }: { order: OrderFull; send: Send }) {
  const { busy, problem, run } = useAction();
  const [note, setNote] = useState("");
  return (
    <Part title="Notes and history">
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => send("notes", { note })).then((ok) => ok && setNote(""));
        }}
      >
        <Field label="Add a note. Only the team sees it">{(id) => <input id={id} value={note} onChange={(e) => setNote(e.target.value)} required maxLength={600} autoComplete="off" className={input} />}</Field>
        <button className={`${button.quiet} min-h-13`} disabled={busy}>
          Add
        </button>
      </form>
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
      <ol className="mt-4 space-y-3">
        {order.events.map((e, i) => (
          <li key={`${e.at}-${i}`}>
            {e.what}
            <span className="block text-[0.95rem] text-ink-soft">
              {e.who}, {when(e.at)}
            </span>
          </li>
        ))}
      </ol>
    </Part>
  );
}

function Cancel({ order, send }: { order: OrderFull; send: Send }) {
  const { busy, problem, run } = useAction();
  return (
    <div className="space-y-2">
      <ConfirmButton
        label="Cancel this order"
        ask={`Cancel ${order.number}? The sarees go back into stock and this can't be undone.${order.paid > 0 ? ` You'll need to refund ${inr(order.paid)}.` : ""}`}
        yes="Cancel the order"
        disabled={busy}
        onYes={() => void run(() => send("status", { status: "cancelled" }))}
      />
      <Problem>{problem}</Problem>
    </div>
  );
}
