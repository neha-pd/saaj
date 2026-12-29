"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { STATES } from "@/lib/india";
import { api, messageOf } from "@/lib/shop-api";
import { go } from "./Dashboard";
import type { Customer, OrderFull, Settings } from "./types";
import { ConfirmButton, CopyButton, Field, Panel, Problem, Standing, button, input, inr, useAction, wa, when } from "./ui";

const METHODS = [
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank transfer" },
  { id: "cash", label: "Cash" },
  { id: "other", label: "Other" },
];
const methodName = (id: string) => METHODS.find((m) => m.id === id)?.label ?? id;
const whole = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : Math.round(Number(v)));

type Send = (action: string, body: unknown) => Promise<void>;

export function OrderDetail({ number, version, changed }: { number: string; version: number; changed: () => void }) {
  const [order, setOrder] = useState<OrderFull | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    api<OrderFull>(`admin/orders/${number}`, { signal: stop.signal }).then(setOrder, (e) => stop.signal.aborted || setProblem(messageOf(e)));
    return () => stop.abort();
  }, [number, version]);
  useEffect(() => void api<Settings>("admin/settings").then(setSettings, () => {}), []);

  const send: Send = useCallback(
    async (action, body) => {
      setOrder(await api<OrderFull>(`admin/orders/${number}/${action}`, { body }));
      changed();
    },
    [number, changed],
  );

  const back = (
    <button type="button" className="min-h-11 text-navy-800 underline underline-offset-4" onClick={() => go({ order: null })}>
      Back to orders
    </button>
  );
  if (problem) return <div className="space-y-3">{back}<Problem>{problem}</Problem></div>;
  if (!order) return <div>{back}<p className="py-10 text-center text-ink-soft" role="status">Opening {number}…</p></div>;

  const { customer: c } = order;
  const link = `${window.location.origin}/order/?id=${order.id}`;
  return (
    <article className="space-y-4" aria-labelledby="order-title">
      {back}
      <header className="space-y-2">
        <h2 id="order-title" className="text-3xl">
          {c.name}
        </h2>
        <p className="text-ink-soft">
          {order.number} · {order.source === "website" ? "from the website" : "added by staff"} · {when(order.createdAt)}
        </p>
        <p className="flex flex-wrap items-center gap-2">
          <Standing order={order} />
          <span className="text-ink-soft">{order.pastOrders === 0 ? "First order" : `Ordered ${order.pastOrders === 1 ? "once" : `${order.pastOrders} times`} before`}</span>
        </p>
      </header>

      <NextStep order={order} settings={settings} link={link} send={send} />
      {order.customerNote && (
        <Panel title="Customer's note">
          <p className="whitespace-pre-line">{order.customerNote}</p>
        </Panel>
      )}
      <Items key={`${order.shipping}-${order.discount}-${order.total}`} order={order} send={send} />
      <CustomerPanel order={order} link={link} send={send} />
      {order.payments.length > 0 && (
        <Panel title="Payments">
          <ul className="space-y-3">
            {order.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>
                  {p.amount < 0 ? "Refund by" : "Received by"} {methodName(p.method)}
                  <span className="block text-sm text-ink-soft">
                    {p.reference && `Ref ${p.reference} · `}
                    {p.recordedBy} · {when(p.receivedAt)}
                  </span>
                </span>
                <span className="font-medium">{p.amount < 0 ? `− ${inr(-p.amount)}` : inr(p.amount)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <History order={order} send={send} />
      {order.status !== "cancelled" && order.status !== "delivered" && <Cancel order={order} send={send} />}
    </article>
  );
}

/* -------------------------------------------------- the one thing to do next */

function NextStep({ order, settings, link, send }: { order: OrderFull; settings: Settings | null; link: string; send: Send }) {
  const { busy, problem, run } = useAction();
  const [early, setEarly] = useState(false);
  const { customer: c } = order;
  const first = c.name.split(" ")[0];
  const lines = order.items.map((i, n) => `${n + 1}. ${i.name}${i.colour ? ` (${i.colour})` : ""} × ${i.qty}${i.price == null ? "" : `: ${inr(i.price * i.qty)}`}`);

  if (order.status === "cancelled") {
    return order.paid > 0 ? <PaymentForm order={order} refund send={send} /> : null;
  }

  if (order.payment === "price_needed") {
    return (
      <Panel title="Set the price first">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const prices = order.items.filter((i) => i.price == null).map((i) => ({ itemId: i.id, price: whole(form.get(`p${i.id}`)) }));
            void run(() => send("amounts", { prices }));
          }}
        >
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
      </Panel>
    );
  }

  if (order.status === "delivered" && order.payment === "paid") return null;

  if (order.status === "shipped") {
    const text = `Hello ${first}! Your SAAJ order ${order.number} is on its way${order.courier ? ` with ${order.courier}` : ""}.${order.tracking ? `\nTracking number: ${order.tracking}` : ""}\n\nYour order: ${link}`;
    return (
      <>
        {order.payment !== "paid" && <Collect order={order} settings={settings} link={link} lines={lines} send={send} />}
        <Panel title="On the way">
          {(order.courier || order.tracking) && (
            <p className="mb-3">
              {order.courier} {order.tracking && <span className="font-medium select-all">{order.tracking}</span>}
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <a href={wa(c.phone, text)} target="_blank" rel="noopener noreferrer" className={button.whatsapp}>
              Send tracking
            </a>
            <button type="button" className={button.primary} disabled={busy} onClick={() => run(() => send("status", { status: "delivered", allowUnpaid: true }))}>
              Mark delivered
            </button>
          </div>
          <div className="mt-3 empty:hidden"><Problem>{problem}</Problem></div>
        </Panel>
      </>
    );
  }

  if (order.payment !== "paid" && !early) {
    return (
      <>
        <Collect order={order} settings={settings} link={link} lines={lines} send={send} />
        {order.status !== "delivered" && (
          <button type="button" className="min-h-11 text-sm text-ink-soft underline underline-offset-4" onClick={() => setEarly(true)}>
            Ship before it&rsquo;s paid
          </button>
        )}
      </>
    );
  }

  const missing = !c.address || !c.city || !c.pincode;
  return (
    <Panel title={order.payment === "paid" ? "Pack and ship" : `Ship with ${inr(order.due!)} still due`}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(() => send("status", { status: "shipped", courier: form.get("courier"), tracking: form.get("tracking"), allowUnpaid: order.payment !== "paid" }));
        }}
      >
        {missing && <p className="text-sm text-rose-700">The delivery address isn&rsquo;t complete. Add it below before you ship.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Courier">{(id) => <input id={id} name="courier" list="couriers" maxLength={60} className={input} />}</Field>
          <Field label="Tracking number">{(id) => <input id={id} name="tracking" maxLength={80} autoCapitalize="characters" className={input} />}</Field>
        </div>
        <datalist id="couriers">
          {["India Post", "DTDC", "Blue Dart", "Delhivery", "Professional Couriers"].map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <Problem>{problem}</Problem>
        <div className="flex flex-wrap gap-2">
          <button className={`${button.primary} flex-1`} disabled={busy}>
            Mark shipped
          </button>
          {early && (
            <button type="button" className={button.quiet} onClick={() => setEarly(false)}>
              Go back
            </button>
          )}
        </div>
      </form>
    </Panel>
  );
}

function Collect({ order, settings, link, lines, send }: { order: OrderFull; settings: Settings | null; link: string; lines: string[]; send: Send }) {
  const { customer: c } = order;
  const text = [
    `Hello ${c.name.split(" ")[0]}! Thank you for your SAAJ order ${order.number}.`,
    "",
    ...lines,
    ...(order.shipping != null ? [`Shipping: ${order.shipping === 0 ? "free" : inr(order.shipping)}`] : []),
    ...(order.discount ? [`Discount: − ${inr(order.discount)}`] : []),
    `Total: ${inr(order.total!)}`,
    ...(order.paid ? [`Already paid: ${inr(order.paid)}`, `Still to pay: ${inr(order.due!)}`] : []),
    ...(settings?.payDetails ? ["", settings.payDetails] : []),
    "",
    `Your order: ${link}`,
  ].join("\n");
  return (
    <>
      <Panel title={`Ask for ${inr(order.due!)}`}>
        {order.shipping == null && <p className="mb-3 text-sm text-ink-soft">Shipping isn&rsquo;t set yet. Add it under Sarees and total first if you charge for it.</p>}
        <a href={wa(c.phone, text)} target="_blank" rel="noopener noreferrer" className={`${button.whatsapp} w-full`}>
          Send the total on WhatsApp
        </a>
        {settings && !settings.payDetails && <p className="mt-3 text-sm text-ink-soft">Save how customers should pay in Settings, and it will be added to this message.</p>}
      </Panel>
      <PaymentForm key={order.paid} order={order} send={send} />
    </>
  );
}

function PaymentForm({ order, refund = false, send }: { order: OrderFull; refund?: boolean; send: Send }) {
  const { busy, problem, run } = useAction();
  return (
    <Panel title={refund ? `Refund ${inr(order.paid)}` : "Record a payment"}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const amount = whole(form.get("amount")) ?? 0;
          void run(() => send("payments", { amount: refund ? -amount : amount, method: form.get("method"), reference: form.get("reference"), paidBefore: order.paid }));
        }}
      >
        <p className="text-sm text-ink-soft">{refund ? "Send the money back first, then record it here." : "First check the money is in SAAJ’s account. A screenshot isn’t proof."}</p>
        <fieldset>
          <legend className="mb-1 text-sm text-navy-800">{refund ? "Sent by" : "Received by"}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {METHODS.map((m, i) => (
              <label key={m.id} className="flex min-h-11 cursor-pointer items-center rounded-xl justify-center border border-sand-300 px-2 text-center text-[0.95rem] has-checked:border-navy-800 has-checked:bg-navy-100 has-focus-visible:outline-2 has-focus-visible:outline-rose-600">
                <input type="radio" name="method" value={m.id} defaultChecked={i === 0} className="sr-only" />
                {m.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (₹)">
            {(id) => <input id={id} name="amount" type="number" inputMode="numeric" min={1} step={1} required defaultValue={refund ? order.paid : order.due!} className={input} />}
          </Field>
          <Field label="Reference (optional)">{(id) => <input id={id} name="reference" maxLength={100} className={input} />}</Field>
        </div>
        <Problem>{problem}</Problem>
        <button className={`${button.primary} w-full`} disabled={busy}>
          {refund ? "Record refund" : "Money received"}
        </button>
      </form>
    </Panel>
  );
}

/* ----------------------------------------------------------- order contents */

function Items({ order, send }: { order: OrderFull; send: Send }) {
  const { busy, problem, run } = useAction();
  const [editing, setEditing] = useState(false);
  const locked = order.status === "cancelled";
  return (
    <Panel
      title="Sarees and total"
      action={
        !locked && !editing && order.payment !== "price_needed" ? (
          <button type="button" className="min-h-9 text-navy-800 underline underline-offset-4" onClick={() => setEditing(true)}>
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
        <ul className="divide-y divide-sand-300/70">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-3 first:pt-0">
              <span className="relative h-18 w-14 shrink-0 overflow-hidden rounded-lg bg-ivory-200">{i.photo && <Image src={i.photo} alt="" fill sizes="56px" className="object-cover" />}</span>
              <span className="min-w-0 flex-1">
                {i.name}
                <span className="block text-sm text-ink-soft">
                  {i.colour && `${i.colour} · `}Quantity {i.qty}
                  {i.qty > 1 && i.price != null && ` × ${inr(i.price)}`}
                </span>
              </span>
              {editing ? (
                <input name={`p${i.id}`} aria-label={`Price of one ${i.name}`} type="number" inputMode="numeric" min={1} step={1} required defaultValue={i.price ?? ""} className={`${input} !w-28`} />
              ) : (
                <span>{i.price == null ? "No price" : inr(i.price * i.qty)}</span>
              )}
            </li>
          ))}
        </ul>
        {editing ? (
          <div className="space-y-3 border-t border-sand-300 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Shipping (₹)">{(id) => <input id={id} name="shipping" type="number" inputMode="numeric" min={0} step={1} defaultValue={order.shipping ?? ""} className={input} />}</Field>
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
          <dl className="space-y-1.5 border-t border-sand-300 pt-3">
            <Line label="Shipping" value={order.shipping == null ? "Not set" : order.shipping === 0 ? "Free" : inr(order.shipping)} />
            {order.discount > 0 && <Line label={order.offerCode ? `Discount (${order.offerCode})` : "Discount"} value={`− ${inr(order.discount)}`} />}
            <Line label="Total" value={order.total == null ? "Needs a price" : inr(order.total)} strong />
            {order.paid !== 0 && <Line label="Paid" value={inr(order.paid)} />}
            {order.due != null && order.due < 0 && order.status !== "cancelled" && <Line label="Paid too much" value={inr(-order.due)} strong />}
          </dl>
        )}
      </form>
    </Panel>
  );
}

const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between ${strong ? "font-medium text-navy-800" : ""}`}>
    <dt className={strong ? "" : "text-ink-soft"}>{label}</dt>
    <dd>{value}</dd>
  </div>
);

function CustomerPanel({ order, link, send }: { order: OrderFull; link: string; send: Send }) {
  const { customer: c } = order;
  const { busy, problem, run } = useAction();
  const [editing, setEditing] = useState(false);
  const label = [c.name, c.address, [c.city, c.state].filter(Boolean).join(", ") + (c.pincode ? ` ${c.pincode}` : ""), `Phone ${c.phone}`].filter((x) => x.trim()).join("\n");

  if (editing) {
    return (
      <Panel title="Customer">
        <CustomerForm
          customer={c}
          busy={busy}
          problem={problem}
          onCancel={() => setEditing(false)}
          onSave={(next) => void run(() => send("customer", next)).then((ok) => ok && setEditing(false))}
        />
      </Panel>
    );
  }
  return (
    <Panel
      title="Customer"
      action={
        <button type="button" className="min-h-9 text-navy-800 underline underline-offset-4" onClick={() => setEditing(true)}>
          Change
        </button>
      }
    >
      <address className="whitespace-pre-line not-italic">{label}</address>
      {!c.address && <p className="mt-1 text-sm text-rose-700">No address yet.</p>}
      {c.email && <p className="mt-1 break-all text-ink-soft">{c.email}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <CopyButton text={label} label="Copy address" />
        <a href={`tel:+91${c.phone}`} className={button.quiet}>
          Call
        </a>
        <a href={wa(c.phone, `Hello ${c.name.split(" ")[0]}! This is SAAJ, about your order ${order.number}.`)} target="_blank" rel="noopener noreferrer" className={button.quiet}>
          WhatsApp
        </a>
        <CopyButton text={link} label="Copy order link" />
      </div>
    </Panel>
  );
}

export function CustomerFields({ customer: c }: { customer?: Customer }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">{(id) => <input id={id} name="name" required maxLength={100} defaultValue={c?.name} className={input} />}</Field>
        <Field label="WhatsApp number">{(id) => <input id={id} name="phone" type="tel" required defaultValue={c?.phone} className={input} />}</Field>
      </div>
      <Field label="House, street and area">{(id) => <textarea id={id} name="address" rows={2} maxLength={400} defaultValue={c?.address} className={input} />}</Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="PIN code">{(id) => <input id={id} name="pincode" inputMode="numeric" maxLength={6} defaultValue={c?.pincode} className={input} />}</Field>
        <Field label="City">{(id) => <input id={id} name="city" maxLength={80} defaultValue={c?.city} className={input} />}</Field>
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
      <Field label="Email (optional)">{(id) => <input id={id} name="email" type="email" defaultValue={c?.email} className={input} />}</Field>
    </>
  );
}

function CustomerForm({ customer, busy, problem, onSave, onCancel }: { customer: Customer; busy: boolean; problem: string | null; onSave: (c: unknown) => void; onCancel: () => void }) {
  return (
    <form
      className="space-y-3"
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
    <Panel title="Notes and history">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => send("notes", { note })).then((ok) => ok && setNote(""));
        }}
      >
        <input aria-label="Add a private note" placeholder="Add a private note" value={note} onChange={(e) => setNote(e.target.value)} required maxLength={600} className={input} />
        <button className={button.quiet} disabled={busy}>
          Add
        </button>
      </form>
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
      <ol className="mt-4 space-y-3">
        {order.events.map((e, i) => (
          <li key={`${e.at}-${i}`}>
            {e.what}
            <span className="block text-sm text-ink-soft">
              {e.who} · {when(e.at)}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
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
