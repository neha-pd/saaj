"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { go } from "./Dashboard";
import { NewOrder } from "./NewOrder";
import { OrderDetail } from "./OrderDetail";
import { DoneCard, PaidStep, TrackingStep, deliver, firstName, type Done } from "./OrderSteps";
import type { OrderFull, OrderRow, Summary } from "./types";
import { Problem, Standing, button, downloadCsv, input, inr, useAction, when } from "./ui";

const QUEUES = [
  { id: "new", label: "New", count: "newOrders", empty: "No new orders right now." },
  { id: "collect", label: "To collect", count: "toCollect", empty: "Nothing to collect. Every open order is paid." },
  { id: "ship", label: "To ship", count: "toShip", empty: "Nothing to pack. Orders appear here once they're paid." },
  { id: "shipped", label: "On the way", count: "onTheWay", empty: "No parcels on the way." },
  { id: "done", label: "Delivered", empty: "No delivered orders yet." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled orders." },
  { id: "all", label: "All", empty: "No orders yet. Orders from the website appear here by themselves." },
] as const;

type Page = { orders: OrderRow[]; next: number | null };

export function Orders({ summary, version, changed }: { summary: Summary | null; version: number; changed: () => void }) {
  const params = useSearchParams();
  const queue = QUEUES.find((q) => q.id === params.get("queue"))?.id ?? "all";
  const open = params.get("order");
  const adding = params.get("add") === "order";
  // ?q= comes from a customer's "See their orders".
  const [typed, setTyped] = useState(params.get("q") ?? "");
  const [search, setSearch] = useState(typed);
  const [page, setPage] = useState<(Page & { key: string }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const more = useAction();
  const step = useAction();
  /** The order whose small form is open in the list. */
  const [quick, setQuick] = useState<{ order: OrderRow; what: "paid" | "tracking" } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const finish = (what: Done["what"], order: OrderFull) => {
    setQuick(null);
    setDone({ what, order });
    changed();
  };
  const exporting = useAction();
  const key = `${queue}|${search}`;

  useEffect(() => {
    const t = setTimeout(() => setSearch(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    const stop = new AbortController();
    api<Page>(`admin/orders?${new URLSearchParams({ queue, search })}`, { signal: stop.signal }).then(
      (p) => {
        setPage({ ...p, key: `${queue}|${search}` });
        setProblem(null);
      },
      (e) => stop.signal.aborted || setProblem(messageOf(e)),
    );
    return () => stop.abort();
  }, [queue, search, version]);

  const list = page?.key === key ? page : null;

  async function exportAll() {
    const rows: OrderRow[] = [];
    let before: number | null = null;
    do {
      const p: Page = await api<Page>(`admin/orders?${new URLSearchParams({ queue, search, ...(before ? { before: String(before) } : {}) })}`);
      rows.push(...p.orders);
      before = p.next;
    } while (before);
    downloadCsv(`saaj-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Order", "Placed", "From", "Status", "Payment", "Customer", "Phone", "Email", "Address", "City", "State", "PIN", "Sarees", "Total", "Paid", "Due", "Courier", "Tracking"],
      ...rows.map((o) => [
        o.number, when(o.createdAt), o.source, o.status, o.payment, o.customer.name, o.customer.phone, o.customer.email, o.customer.address, o.customer.city, o.customer.state, o.customer.pincode,
        o.summary, o.total, o.paid, o.due, o.courier, o.tracking,
      ]),
    ]);
  }

  const side = open ? <OrderDetail key={open} number={open} version={version} changed={changed} /> : adding ? <NewOrder changed={changed} /> : null;

  return (
    <div className={side ? "xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(26rem,34rem)] xl:items-start xl:gap-6" : ""}>
      <div className={`space-y-4 ${side ? "hidden xl:block" : ""}`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl">Orders</h1>
            {summary && (
              <p className="mt-1 text-ink-soft">
                {inr(summary.amountDue)} to collect. {inr(summary.receivedThisMonth)} received this month
                {summary.refundsDue > 0 && <span className="text-rose-700">. {summary.refundsDue} cancelled {summary.refundsDue === 1 ? "order needs" : "orders need"} a refund</span>}.
              </p>
            )}
          </div>
          <button type="button" className={button.primary} onClick={() => go({ add: "order", order: null })}>
            Add an order
          </button>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
          <div className="flex w-max gap-2" role="group" aria-label="Show orders">
            {QUEUES.map((q) => {
              const n = summary && "count" in q ? summary[q.count] : null;
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-pressed={queue === q.id}
                  onClick={() => go({ queue: q.id === "all" ? null : q.id }, true)}
                  className={`min-h-11 rounded-full border px-4 text-[0.95rem] whitespace-nowrap ${queue === q.id ? "border-navy-800 bg-navy-800 text-ivory-50" : "border-sand-300 bg-white text-navy-800 hover:border-navy-800"}`}
                >
                  {q.label}
                  {n != null && n > 0 && <span className={`ml-1.5 font-medium ${queue === q.id ? "text-gold-300" : "text-rose-700"}`}>{n}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2">
          <input type="search" aria-label="Search orders" placeholder="Name, phone, city, saree or order number" value={typed} onChange={(e) => setTyped(e.target.value)} className={input} />
          <button type="button" className={button.quiet} disabled={exporting.busy || !list?.orders.length} onClick={() => exporting.run(exportAll)}>
            {exporting.busy ? "Saving…" : "Download"}
          </button>
        </div>
        <Problem>{problem ?? exporting.problem ?? step.problem}</Problem>

        {!list ? (
          !problem && <p className="py-10 text-center text-ink-soft" role="status">Loading orders…</p>
        ) : list.orders.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-sand-300 px-4 py-14 text-center text-ink-soft">{search ? `Nothing matches “${search}”.` : QUEUES.find((q) => q.id === queue)!.empty}</p>
        ) : (
          <ul className="divide-y divide-sand-300/70 overflow-hidden rounded-2xl border border-sand-300 bg-white">
            {list.orders.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => go({ order: o.number, add: null })}
                  aria-current={open === o.number ? "true" : undefined}
                  className={`flex w-full gap-3 p-3 text-left sm:gap-4 sm:p-4 ${open === o.number ? "bg-ivory-100" : "hover:bg-ivory-50"}`}
                >
                  <span className="relative h-18 w-14 shrink-0 overflow-hidden rounded-lg bg-ivory-200">{o.photo && <Image src={o.photo} alt="" fill sizes="56px" className="object-cover" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium text-navy-800">{o.customer.name}</span>
                      <span className="shrink-0 font-medium">{o.total == null ? "" : inr(o.total)}</span>
                    </span>
                    <span className="block truncate text-[0.95rem] text-ink-soft">{o.summary}</span>
                    <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <Standing order={o} />
                      <span className="text-sm text-ink-soft">
                        {o.number} · {when(o.createdAt)}
                      </span>
                    </span>
                  </span>
                </button>
                <Steps
                  order={o}
                  open={quick?.order.id === o.id ? quick.what : null}
                  busy={step.busy}
                  onOpen={(what) => (setDone(null), setQuick(what && { order: o, what }))}
                  onDelivered={() => void step.run(async () => finish("delivered", await deliver(o)))}
                />
                {quick?.order.id === o.id && (
                  <div className="border-t border-sand-300/70 bg-ivory-100 p-4">
                    {quick.what === "paid" ? <PaidStep order={o} onDone={(x) => finish("paid", x)} onOther={() => go({ order: o.number, add: null })} /> : <TrackingStep order={o} onDone={(x) => finish("sent", x)} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {list?.next && (
          <button
            type="button"
            className={`${button.quiet} w-full`}
            disabled={more.busy}
            onClick={() =>
              more.run(async () => {
                const p = await api<Page>(`admin/orders?${new URLSearchParams({ queue, search, before: String(list.next) })}`);
                setPage((now) => (now?.key === key ? { key, orders: [...now.orders, ...p.orders], next: p.next } : now));
              })
            }
          >
            Show older orders
          </button>
        )}
      </div>
      {done && !open && (
        <DoneCard
          key={done.order.number + done.what}
          done={done}
          onClose={() => setDone(null)}
          onUndone={() => (setDone(null), changed())}
          onNext={() => {
            // It may have left this list (To collect), so finish the parcel on the order's own page.
            const row = list?.orders.find((o) => o.id === done.order.id);
            setDone(null);
            if (row) setQuick({ order: { ...row, ...done.order }, what: "tracking" });
            else go({ order: done.order.number, add: null });
          }}
        />
      )}
      {side && <div className="xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">{side}</div>}
    </div>
  );
}

/** The next step for one order, right on the list. */
function Steps({ order: o, open, busy, onOpen, onDelivered }: { order: OrderRow; open: "paid" | "tracking" | null; busy: boolean; onOpen: (what: "paid" | "tracking" | null) => void; onDelivered: () => void }) {
  const small = "!min-h-11 !px-4";
  const due = o.due != null && o.due > 0;
  const packed = o.status === "shipped" || o.status === "delivered";
  const see = () => go({ order: o.number, add: null });
  const toggle = (what: "paid" | "tracking", label: string) => (
    <button type="button" aria-expanded={open === what} className={`${open === what ? button.quiet : button.primary} ${small}`} onClick={() => onOpen(open === what ? null : what)}>
      {open === what ? "Close" : label}
      <span className="sr-only"> {o.number}</span>
    </button>
  );
  const list =
    o.status === "cancelled" ? o.paid > 0 && <button type="button" className={`${button.quiet} ${small}`} onClick={see}>Record the refund</button>
    : o.payment === "price_needed" ? <button type="button" className={`${button.primary} ${small}`} onClick={see}>Set the price</button>
    : (
      <>
        {due && toggle("paid", `${firstName(o)} paid`)}
        {!due && !packed && toggle("tracking", "Add tracking")}
        {o.status === "shipped" && (
          <button type="button" className={`${due ? button.quiet : button.primary} ${small}`} disabled={busy} onClick={onDelivered}>
            Delivered
            <span className="sr-only"> {o.number}</span>
          </button>
        )}
        {!packed && due && <button type="button" className={`${button.quiet} ${small}`} onClick={see}>Send the total</button>}
      </>
    );
  return <div className="flex flex-wrap gap-2 px-3 pb-3 empty:hidden max-sm:pl-20 sm:px-4 sm:pb-4 sm:pl-22">{list}</div>;
}
