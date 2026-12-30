"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { go } from "./Dashboard";
import { useDesk } from "./desk";
import { Icon } from "./icons";
import { LANES, NEXT, firstName, laneOf, type LaneId } from "./OrderSteps";
import type { OrderFull, OrderRow, Summary } from "./types";
import { PageTitle, Pic, Problem, Standing, ago, button, choice, downloadCsv, input, inr, textButton, useAction, when } from "./ui";

type Page = { orders: OrderRow[]; next: number | null };
const FINISHED = [
  { id: "done", label: "Delivered", empty: "No delivered orders yet." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled orders." },
  { id: "all", label: "All orders", empty: "No orders yet. Orders from the website appear here by themselves." },
] as const;

/** The first `pages` pages of one list, so older orders someone opened stay on the screen when it reads again. */
export async function readOrders(queue: string, search: string, pages = 1, signal?: AbortSignal): Promise<Page> {
  const orders: OrderRow[] = [];
  let next: number | null = null;
  for (let n = 0; n < pages && (n === 0 || next); n++) {
    const page: Page = await api<Page>(`admin/orders?${new URLSearchParams({ queue, search, ...(next ? { before: String(next) } : {}) })}`, { signal });
    orders.push(...page.orders);
    next = page.next;
  }
  return { orders, next };
}

const waitedLong = (o: OrderRow) => laneOf(o) === "collect" && Date.now() - Date.parse(o.createdAt) > 86_400_000;

export function Orders({ summary, version }: { summary: Summary | null; version: number }) {
  const params = useSearchParams();
  const desk = useDesk();
  const queue = params.get("queue");
  const lane = LANES.find((l) => l.queue === queue)?.id ?? "new";
  const finished = FINISHED.find((f) => f.id === queue)?.id ?? "done";
  // ?q= comes from a customer's "See their orders".
  const [typed, setTyped] = useState(params.get("q") ?? "");
  const [search, setSearch] = useState(typed);
  const [open, setOpen] = useState<{ key: string; lanes: Page[] } | null>(null);
  const [list, setList] = useState<(Page & { key: string }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** How many pages of each list are on the screen. */
  const [pages, setPages] = useState({ open: 1, list: 1 });
  const exporting = useAction();
  const back = useAction();
  const [held, setHeld] = useState<OrderRow | null>(null);
  const [over, setOver] = useState<LaneId | null>(null);
  const steps = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    const stop = new AbortController();
    Promise.all(LANES.map((l) => readOrders(l.queue, search, pages.open, stop.signal))).then(
      (lanes) => (setOpen({ key: search, lanes }), setProblem(null)),
      (e) => stop.signal.aborted || setProblem(messageOf(e)),
    );
    return () => stop.abort();
  }, [search, version, pages.open]);

  useEffect(() => {
    const stop = new AbortController();
    readOrders(finished, search, pages.list, stop.signal).then(
      (p) => setList({ ...p, key: `${finished}|${search}` }),
      (e) => stop.signal.aborted || setProblem(messageOf(e)),
    );
    return () => stop.abort();
  }, [finished, search, version, pages.list]);

  // On phones the steps are wider than the screen: the chosen one stays in view, also once its count makes it wider.
  const counted = open !== null;
  useEffect(() => {
    const row = steps.current;
    const chip = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.clientWidth) / 2, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [lane, counted]);

  const board = open?.key === search ? open : null;
  // The server's lists overlap (a new order still has to be paid). Each order shows once, in its earliest lane.
  const once = new Map(board?.lanes.flatMap((p) => p.orders.map((o) => [o.id, o] as const)));
  const inLane = (id: LaneId) => [...once.values()].filter((o) => laneOf(o) === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const moreOpen = board?.lanes.some((p) => p.next);
  const rows = list?.key === `${finished}|${search}` ? list : null;

  const exportAll = async () => {
    const all = (await readOrders("all", search, 10_000)).orders;
    downloadCsv(`saaj-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Order", "Placed", "From", "Status", "Payment", "Customer", "Phone", "Email", "Address", "City", "State", "PIN", "Sarees", "Total", "Paid", "Due", "Courier", "Tracking"],
      ...all.map((o) => [
        o.number, when(o.createdAt), o.source, o.status, o.payment, o.customer.name, o.customer.phone, o.customer.email, o.customer.address, o.customer.city, o.customer.state, o.customer.pincode,
        o.summary, o.total, o.paid, o.due, o.courier, o.tracking,
      ]),
    ]);
  };

  const drop = (to: LaneId) => {
    const o = held;
    setHeld(null);
    setOver(null);
    if (!o) return;
    const from = laneOf(o) as LaneId;
    const [a, b] = [from, to].map((id) => LANES.findIndex((l) => l.id === id));
    if (a === b) return;
    const name = firstName(o);
    if (b === a + 1) return desk.step(o, NEXT[from].step);
    if (b > a) return desk.say(`First: ${NEXT[from].label.toLowerCase()} for ${name}'s order`);
    if (from === "collect" && o.paid === 0 && o.status === "confirmed") return void back.run(() => api<OrderFull>(`admin/orders/${o.number}/status`, { body: { status: "new" } }).then(() => (desk.changed(), desk.say(`${name}'s order is back in New`))));
    if (from === "sent" && to === "pack") return void back.run(() => api<OrderFull>(`admin/orders/${o.number}/status`, { body: { status: "confirmed" } }).then(() => (desk.changed(), desk.say(`${name}'s order is back in To pack`))));
    desk.say(`To take back a payment, open ${name}'s order`);
  };

  return (
    <>
      <PageTitle
        title="Orders"
        line={
          summary && (
            <>
              {inr(summary.amountDue)} to collect, {inr(summary.receivedThisMonth)} received this month
              {summary.refundsDue > 0 && (
                <>
                  .{" "}
                  <button type="button" className="-my-2 inline-flex min-h-11 items-center font-semibold text-rose-700 underline underline-offset-4" onClick={() => go({ queue: "cancelled" }, true)}>
                    {summary.refundsDue} cancelled {summary.refundsDue === 1 ? "order needs" : "orders need"} a refund
                  </button>
                </>
              )}
            </>
          )
        }
      >
        <div className="dh-find">
          <Icon name="search" />
          <input type="search" aria-label="Search orders" placeholder="Name, town, saree or number" value={typed} onChange={(e) => setTyped(e.target.value)} className={`${input} !pl-12`} />
        </div>
        <button type="button" className={`dh-btn ${button.primary}`} onClick={() => go({ add: "order", order: null })}>
          <Icon name="plus" size={20} />
          Add an order
        </button>
      </PageTitle>
      <div className="mb-4 empty:hidden">
        <Problem>{problem ?? exporting.problem ?? back.problem}</Problem>
      </div>

      <div ref={steps} className="dh-steps" role="group" aria-label="Show">
        {LANES.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={lane === l.id}
            style={{ "--b": l.colour } as React.CSSProperties}
            onClick={() => go({ queue: l.queue }, true)}
          >
            {l.label} {board ? inLane(l.id).length : ""}
          </button>
        ))}
      </div>
      <div className="dh-board" aria-busy={!board}>
        {LANES.map((l) => {
          const mine = inLane(l.id);
          const waiting = l.id === "new" || l.id === "collect";
          const sum = mine.reduce((n, o) => n + ((waiting ? o.due : o.total) ?? 0), 0);
          return (
            <section
              key={l.id}
              aria-label={l.label}
              className={`dh-lane ${lane === l.id ? "dh-show" : ""} ${over === l.id ? "dh-over" : ""}`}
              style={{ "--b": l.colour } as React.CSSProperties}
              onDragOver={(e) => {
                if (!held) return;
                e.preventDefault();
                if (over !== l.id) setOver(l.id);
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver((x) => (x === l.id ? null : x))}
              onDrop={(e) => (e.preventDefault(), drop(l.id))}
            >
              <div className="dh-hd">
                <h2 className="text-[1.35rem]">
                  {l.label} {mine.length > 0 && <span className="font-medium">{mine.length}</span>}
                </h2>
                <span className="font-semibold">{sum > 0 ? inr(sum) : ""}</span>
              </div>
              {mine.map((o) => (
                <Card key={o.id} order={o} dragging={held?.id === o.id} onHold={setHeld} onLetGo={() => (setHeld(null), setOver(null))} />
              ))}
              {mine.length === 0 && <p className="dh-none">{!board ? (problem ? "" : "Loading…") : search ? `Nothing here for “${search}”.` : l.empty}</p>}
            </section>
          );
        })}
      </div>
      {moreOpen && (
        <button type="button" className={`${button.quiet} mt-4`} onClick={() => setPages((p) => ({ ...p, open: p.open + 1 }))}>
          Show older open orders
        </button>
      )}

      <section aria-label="Finished orders" className="mt-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Finished orders">
            {FINISHED.map((f) => (
              <button key={f.id} type="button" aria-pressed={finished === f.id} className={choice(finished === f.id)} onClick={() => (setPages((p) => ({ ...p, list: 1 })), go({ queue: f.id }, true))}>
                {f.label}
              </button>
            ))}
          </div>
          <button type="button" className={`${textButton} gap-2 px-2 min-[800px]:ml-auto`} disabled={exporting.busy} onClick={() => exporting.run(exportAll)}>
            <Icon name="download" size={20} />
            {exporting.busy ? "Preparing…" : search ? "Download these orders" : "Download all orders"}
          </button>
        </div>
        <div className="dh-tablewrap !mt-3">
          {rows?.orders.map((o) => (
            <button key={o.id} type="button" className="dh-tr text-left" onClick={() => desk.see(o.number)}>
              <Pic src={o.photo} />
              <span className="truncate">
                <b>{o.customer.name}</b>
              </span>
              <span className="truncate">
                {finished !== "done" && (
                  <span className="mr-2 min-[800px]:hidden">
                    <Standing order={o} />
                  </span>
                )}
                {o.summary}
              </span>
              <span>
                <b>{o.total == null ? "" : inr(o.total)}</b>
              </span>
              <span>
                <Standing order={o} />
              </span>
            </button>
          ))}
          {!rows?.orders.length && <p className="px-5 py-10 text-center text-ink-soft">{!rows ? (problem ? "" : "Loading…") : search ? `Nothing here for “${search}”.` : FINISHED.find((f) => f.id === finished)!.empty}</p>}
        </div>
        {rows?.next && (
          <button type="button" className={`${button.quiet} mt-4`} onClick={() => setPages((p) => ({ ...p, list: p.list + 1 }))}>
            Show older orders
          </button>
        )}
      </section>
    </>
  );
}

/** One order on the board: the saree, who it is for, and the one thing to do next. */
function Card({ order: o, dragging, onHold, onLetGo }: { order: OrderRow; dragging: boolean; onHold: (o: OrderRow) => void; onLetGo: () => void }) {
  const desk = useDesk();
  const next = NEXT[laneOf(o) as LaneId];
  const part = o.due != null && o.paid > 0 && o.due > 0;
  return (
    <article
      className={`dh-ord ${dragging ? "dh-drag" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", o.number);
        onHold(o);
      }}
      onDragEnd={onLetGo}
    >
      <button type="button" className="dh-open text-left" onClick={() => desk.see(o.number)}>
        <span className="dh-pics">
          <Pic src={o.photo} className="h-full w-full rounded-md" />
          {o.pieces > 1 && <span>+{o.pieces - 1}</span>}
        </span>
        <span className="min-w-0">
          <h3 className="break-words">{o.customer.name}</h3>
          <p className="line-clamp-2">{o.summary}</p>
          <p className="dh-cost">{o.total == null ? "No price yet" : part ? `${inr(o.due!)} still to come` : inr(o.total)}</p>
          <p className={waitedLong(o) ? "dh-late" : ""}>
            {[o.customer.city, ago(o.createdAt)].filter(Boolean).join(", ")}
            {laneOf(o) === "collect" && (o.status === "shipped" || o.status === "delivered") && `, already ${o.status === "shipped" ? "sent" : "delivered"}`}
          </p>
        </span>
      </button>
      <button type="button" className={`dh-btn ${button.primary} !px-3`} onClick={() => desk.step(o, next.step)}>
        {o.payment === "price_needed" ? "Set the price" : next.label}
        <span className="sr-only">, {o.number}</span>
      </button>
    </article>
  );
}
