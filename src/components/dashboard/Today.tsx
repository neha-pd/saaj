"use client";

import { useEffect, useRef, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { readTracking } from "../../../server/src/couriers";
import { go } from "./Dashboard";
import { useDesk } from "./desk";
import { Icon } from "./icons";
import type { Chat } from "./Instagram";
import { LANES, METHODS, NEXT, deliver, firstName, laneOf, type LaneId } from "./OrderSteps";
import { readOrders } from "./Orders";
import type { OrderFull, OrderRow, Saree, Staff, Summary } from "./types";
import { PageTitle, Pic, Problem, ago, button, inr, olderThan, textButton, useAction } from "./ui";

/** Orders shown here. The rest wait on the board. */
const MOST = 12;
const DAY = 86_400_000;
const colour = (v: string) => ({ "--b": v }) as React.CSSProperties;
const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** Opens first: what waits for the team now, the money of the week, and sarees that are almost gone. */
export function Today({ staff, summary, chats, version, onOpen }: { staff: Staff; summary: Summary | null; chats: Chat[]; version: number; onOpen: (tab: "orders" | "instagram" | "sarees" | "posters") => void }) {
  const desk = useDesk();
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [sarees, setSarees] = useState<Saree[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    Promise.all((["new", "ship", "collect", "shipped"] as const).map((q) => readOrders(q, "", 1, stop.signal))).then(
      (all) => (setOrders([...new Map(all.flatMap((p) => p.orders).map((o) => [o.id, o])).values()]), setProblem(null)),
      (e) => stop.signal.aborted || setProblem(messageOf(e)),
    );
    api<Saree[]>("admin/sarees", { signal: stop.signal }).then(setSarees, () => {});
    return () => stop.abort();
  }, [version]);

  const inLane = (id: LaneId) => (orders ?? []).filter((o) => laneOf(o) === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const jobs = [...inLane("new"), ...inLane("pack"), ...inLane("collect")];
  const waiting = (summary ? summary.toCollect + summary.toShip : jobs.length) + (chats.length ? 1 : 0);
  const low = (sarees ?? []).filter((s) => !s.hidden && s.stock != null && s.stock < 3).sort((a, b) => a.stock! - b.stock!);

  return (
    <>
      <PageTitle title={`${hello()}, ${staff.name.split(" ")[0]}`} line={orders ? (waiting ? `${waiting} ${waiting === 1 ? "thing needs" : "things need"} you today.` : "Nothing is waiting for you.") : "Looking at what is new…"} />
      <Tell orders={orders ?? []} sarees={sarees ?? []} />
      <div className="mb-4 empty:hidden">
        <Problem>{problem}</Problem>
      </div>
      <div className="dh-today">
        <div>
          <div className="dh-jobs">
            {jobs.slice(0, MOST).map((o) => (
              <Job key={o.id} order={o} />
            ))}
            {chats.length > 0 && (
              <article className="dh-job">
                <span className="dh-im dh-ico rounded-[7px]" style={colour("var(--blush)")}>
                  <Icon name="instagram" />
                </span>
                <button type="button" className="dh-open min-w-0 text-left" onClick={() => onOpen("instagram")}>
                  <span className="dh-st" style={colour("var(--blush)")}>
                    Instagram
                  </span>
                  <h3>
                    {chats.length} {chats.length === 1 ? "person is" : "people are"} waiting for an answer
                  </h3>
                  <p className="truncate">
                    {chats[0].name}: {chats[0].last}
                  </p>
                </button>
                <button type="button" className={`dh-btn ${button.primary}`} onClick={() => onOpen("instagram")}>
                  Answer
                </button>
              </article>
            )}
            {!orders && !problem && [1, 2, 3].map((n) => <div key={n} aria-hidden className="h-32 animate-pulse rounded-xl bg-white/70" />)}
            {orders && jobs.length === 0 && chats.length === 0 && (
              <div className="dh-done-all">
                <h2>All done. Have some chai.</h2>
                <p>New orders and messages show up here by themselves.</p>
              </div>
            )}
          </div>
          {summary && summary.toCollect + summary.toShip > Math.min(jobs.length, MOST) && (
            <button type="button" className={`${button.quiet} mt-4`} onClick={() => onOpen("orders")}>
              See all {summary.toCollect + summary.toShip} on the board
            </button>
          )}
        </div>
        <aside>
          <Money summary={summary} />
          <section className="dh-box">
            <div className="dh-hd">
              <h2 className="text-[1.45rem]">Quick</h2>
            </div>
            <div className="dh-quick">
              <button type="button" className="text-left" style={colour("var(--mint)")} onClick={() => go({ tab: "sarees", add: "saree" })}>
                <Icon name="photo" />
                Add a saree
              </button>
              <button type="button" className="text-left" style={colour("var(--sun)")} onClick={() => go({ add: "order" })}>
                <Icon name="plus" />
                Add an order
              </button>
              <button type="button" className="text-left" style={colour("var(--blush)")} onClick={() => onOpen("posters")}>
                <Icon name="posters" />
                Make a poster
              </button>
            </div>
          </section>
          {low.length > 0 && (
            <section className="dh-box">
              <div className="dh-hd">
                <h2 className="text-[1.45rem]">Almost gone</h2>
                <button type="button" className={textButton} onClick={() => onOpen("sarees")}>
                  All sarees
                </button>
              </div>
              {low.slice(0, 6).map((s) => (
                <Low key={s.slug} saree={s} onChange={(next) => setSarees((all) => all?.map((x) => (x.slug === next.slug ? next : x)) ?? null)} onGone={desk.changed} />
              ))}
              {low.length > 6 && <p className="pt-3 text-ink-soft">And {low.length - 6} more under Sarees.</p>}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function Job({ order: o }: { order: OrderRow }) {
  const desk = useDesk();
  const id = laneOf(o) as LaneId;
  const lane = LANES.find((l) => l.id === id)!;
  const name = firstName(o);
  const late = id === "collect" && olderThan(o.createdAt, DAY);
  const says = o.payment === "price_needed" ? `${name}'s order needs a price` : id === "new" ? `${name} is waiting for the total` : id === "pack" ? `Pack ${name}'s order` : late ? `${name} hasn't paid yet` : `Has ${name} paid?`;
  return (
    <article className="dh-job">
      <Pic src={o.photo} className="dh-im" />
      <button type="button" className="dh-open min-w-0 text-left" onClick={() => desk.see(o.number)}>
        <span className="dh-st" style={colour(lane.colour)}>
          {lane.label}
        </span>
        <h3>{says}</h3>
        <p className="line-clamp-2">
          {o.summary}
          {o.total != null && `, ${inr(id === "collect" ? o.due! : o.total)}`}
        </p>
        <p className={late ? "dh-late" : ""}>{[o.customer.city, ago(o.createdAt)].filter(Boolean).join(", ")}</p>
      </button>
      <button type="button" className={`dh-btn ${button.primary}`} onClick={() => desk.step(o, NEXT[id].step)}>
        {o.payment === "price_needed" ? "Set the price" : NEXT[id].label}
        <span className="sr-only">, {o.number}</span>
      </button>
    </article>
  );
}

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const short = (n: number) => (Math.abs(n) < 1000 ? String(n) : `${(n / 1000).toFixed(1).replace(".0", "")}k`);

function Money({ summary }: { summary: Summary | null }) {
  const week = summary?.week ?? [];
  const most = Math.max(1, ...week.map((d) => d.amount));
  const sum = week.reduce((n, d) => n + d.amount, 0);
  return (
    <section className="dh-box dh-money">
      <div className="dh-hd">
        <h2 className="text-[1.45rem]">Money this week</h2>
      </div>
      <b>{summary ? inr(sum) : "…"}</b>
      {summary && <p className="mt-1.5 text-ink-soft">{summary.amountDue > 0 ? `${inr(summary.amountDue)} still to come` : sum > 0 ? "Every open order is paid" : "Payments you record show up here"}</p>}
      <ul className="dh-bars" aria-label="Money received on each of the last seven days">
        {week.map((d, i) => (
          <li key={d.day} className={i === 6 ? "dh-now" : ""}>
            <span>{d.amount ? short(d.amount) : ""}</span>
            <i style={{ height: Math.round((Math.max(0, d.amount) / most) * 82) }} />
            {i === 6 ? "Today" : weekday.format(new Date(`${d.day}T00:00:00Z`))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Low({ saree: s, onChange, onGone }: { saree: Saree; onChange: (s: Saree) => void; onGone: () => void }) {
  const desk = useDesk();
  const { busy, run } = useAction();
  const by = (change: number) =>
    run(async () => {
      try {
        onChange(await api<Saree>(`admin/sarees/${s.slug}/stock`, { body: { change } }));
        onGone();
      } catch (e) {
        desk.sorry(e);
      }
    });
  return (
    <div className="dh-low">
      <Pic src={s.photos[0]?.src} />
      <button type="button" className="min-h-11 text-left hover:text-rose-600" onClick={() => go({ tab: "sarees", saree: s.slug })}>
        {s.name}
      </button>
      <div className={`dh-count !grid-cols-[2.75rem_1.75rem_2.75rem] ${s.stock ? "dh-lowc" : "dh-zero"}`} role="group" aria-label={`Pieces of ${s.name}`}>
        <button type="button" aria-label={`One less ${s.name}`} disabled={busy || !s.stock} className="disabled:opacity-35" onClick={() => by(-1)}>
          −
        </button>
        <span aria-live="polite">{s.stock}</span>
        <button type="button" aria-label={`One more ${s.name}`} disabled={busy} onClick={() => by(1)}>
          +
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------ tell me what happened */

/** What was understood. Nothing happens before someone says yes. */
type Heard = { text: string; yes?: () => Promise<void>; choose?: { label: string; pick: () => Heard }[] };

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}\s-]/gu, " ");
/** Words that say what happened. Whatever is left is a name or a saree. */
const ACTION = new Set(
  "a an the of for to by with in and is was has have had her his him she he they their it its on from at via paid pay payment money came come gave sent send parcel courier posted shipped dispatched couriered got get received reached delivered saree sarees sari order orders upi gpay phonepe paytm bank neft imps rtgs transfer cash other stock piece pieces left price cost costs now only rs inr rupees full tracking number no awb consignment today yesterday set make change new india post dtdc blue dart bluedart delhivery professional couriers xpressbees ekart shiprocket".split(" "),
);

function Tell({ orders, sarees }: { orders: OrderRow[]; sarees: Saree[] }) {
  const desk = useDesk();
  const [text, setText] = useState("");
  const [heard, setHeard] = useState<Heard | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const { busy, problem, run } = useAction();

  /** Finds the orders someone means: by order number, or by the name in the sentence. Asks the server, so older ones count too. */
  async function findOrders(said: string, lanes: LaneId[]): Promise<OrderRow[]> {
    const number = /\bSAAJ-?(\d{4,9})\b/i.exec(said)?.[1];
    const names = plain(said.replace(/https?:\S+/g, " ")).split(/\s+/).filter((w) => w.length > 1 && !ACTION.has(w) && !/\d/.test(w));
    const asks = number ? [number] : names.slice(0, 4);
    const pages = await Promise.all(asks.flatMap((w) => lanes.map((l) => readOrders(LANES.find((x) => x.id === l)!.queue, w))));
    const found = [...new Map(pages.flatMap((p) => p.orders).map((o) => [o.id, o])).values()].filter((o) => lanes.includes(laneOf(o) as LaneId));
    if (number) return found.filter((o) => o.number === `SAAJ-${number}`);
    const score = (o: OrderRow) => {
      const words = plain(o.customer.name).split(/\s+/);
      return names.filter((n) => words.includes(n)).length;
    };
    const best = Math.max(0, ...found.map(score));
    return best ? found.filter((o) => score(o) === best) : [];
  }

  /** One match is taken. With several, the team chooses. */
  const which = <T,>(list: T[], label: (x: T) => string, then: (x: T) => Heard, ask: string): Heard => (list.length === 1 ? then(list[0]) : { text: ask, choose: list.slice(0, 6).map((x) => ({ label: label(x), pick: () => then(x) })) });
  const orderLabel = (o: OrderRow) => [o.customer.name, o.customer.city, o.total == null ? "" : inr(o.total), o.number].filter(Boolean).join(", ");

  function findSarees(said: string) {
    const words = plain(said).split(/\s+/).filter((w) => w.length > 2 && !ACTION.has(w) && !/^\d+$/.test(w));
    const score = (s: Saree) => {
      const all = plain([s.name, s.code, s.fabric, ...s.colours.map((c) => c.name)].join(" ")).split(/\s+/);
      const name = plain(s.name).split(/\s+/);
      return words.reduce((n, w) => n + (name.includes(w) ? 2 : all.includes(w) ? 1 : 0), 0);
    };
    const best = Math.max(0, ...sarees.map(score));
    return best ? sarees.filter((s) => score(s) === best) : [];
  }

  async function hear(said: string): Promise<Heard> {
    const q = plain(said);
    const has = (words: string) => new RegExp(`\\b(${words})\\b`).test(q);
    const numbers = (said.replace(/\bSAAJ-?\d+/gi, "").replace(/[₹,]/g, "").match(/\b\d{1,7}\b/g) ?? []).map(Number);
    const amount = numbers.at(-1);

    if (has("stock|piece|pieces|left") && amount !== undefined) {
      const found = findSarees(said);
      if (found.length)
        return which(
          found,
          (s) => s.name,
          (s) => ({
            text: `Set ${s.name} to ${amount} ${amount === 1 ? "piece" : "pieces"}?${s.stock == null ? "" : ` It has ${s.stock} now.`}`,
            yes: async () => {
              const set = (stock: number | null) => api(`admin/sarees/${s.slug}`, { method: "PATCH", body: { stock } });
              await set(amount);
              desk.changed();
              desk.say(`${s.name} has ${amount} ${amount === 1 ? "piece" : "pieces"}`, () => set(s.stock));
            },
          }),
          "Which saree?",
        );
    }
    if (has("price|cost|costs") && amount) {
      const found = findSarees(said);
      if (found.length)
        return which(
          found,
          (s) => (s.price == null ? s.name : `${s.name}, ${inr(s.price)}`),
          (s) => ({
            text: `Change ${s.name}${s.price == null ? "" : ` from ${inr(s.price)}`} to ${inr(amount)}?`,
            yes: async () => {
              const set = (price: number | null) => api(`admin/sarees/${s.slug}`, { method: "PATCH", body: { price } });
              await set(amount);
              desk.changed();
              desk.say(`${s.name} is now ${inr(amount)}`, () => set(s.price));
            },
          }),
          "Which saree?",
        );
    }
    if (has("paid|payment|money|gpay|phonepe|paytm")) {
      const found = (await findOrders(said, ["collect", "new"])).filter((o) => o.due != null && o.due > 0);
      if (found.length) {
        const method = has("cash") ? "cash" : has("bank|neft|imps|rtgs|transfer") ? "bank" : "upi";
        return which(
          found,
          orderLabel,
          (o) => {
            const value = amount && amount <= o.due! ? amount : o.due!;
            const over = amount && amount > o.due! ? ` Only ${inr(o.due!)} is still to come on this order.` : "";
            return {
              text: `Did ${inr(value)} from ${o.customer.name} come by ${METHODS.find((m) => m.id === method)!.label}?${over}${method === "cash" ? "" : " Check the bank or UPI app first."}`,
              yes: async () => desk.finish("paid", await api<OrderFull>(`admin/orders/${o.number}/payments`, { body: { amount: value, method, paidBefore: o.paid } }), o),
            };
          },
          "Which order was paid?",
        );
      }
      return { text: "I couldn't find an unpaid order with that name. Write the name as it is on the order, or the order number." };
    }
    const link = /https?:\/\/\S+/.exec(said)?.[0];
    const token = said.replace(/\bSAAJ-?\d+/gi, "").split(/\s+/).map((w) => w.replace(/[.,;]+$/, "")).find((w) => !w.startsWith("http") && (w.match(/\d/g)?.length ?? 0) >= 5);
    if (link || token || has("sent|shipped|courier|couriered|parcel|posted|dispatched")) {
      const found = await findOrders(said, ["pack"]);
      if (found.length) {
        const read = link || token ? readTracking(link ?? token!) : null;
        // The courier may be named beside the number: "sent Rekha's parcel by DTDC D12345678".
        const courier = read?.courier || readTracking(`${plain(said)} 0`).courier;
        return which(
          found,
          orderLabel,
          (o) => ({
            text: `Mark ${o.customer.name}'s parcel as sent${courier ? ` with ${courier}` : ""}${read?.tracking ? `, number ${read.tracking}` : ", without a tracking number"}?`,
            yes: async () => desk.finish("sent", await api<OrderFull>(`admin/orders/${o.number}/status`, { body: { status: "shipped", tracking: link ?? token ?? "", ...(courier && { courier }) } }), o),
          }),
          "Whose parcel?",
        );
      }
      return { text: "I couldn't find a paid order to send with that name. If it isn't paid yet, tell me about the money first." };
    }
    if (has("got|received|reached|delivered")) {
      const found = await findOrders(said, ["sent"]);
      if (found.length) return which(found, orderLabel, (o) => ({ text: `Has ${o.customer.name}'s order reached?`, yes: async () => desk.finish("delivered", await deliver(o), o) }), "Whose order reached?");
      return { text: "I couldn't find a parcel on the way with that name." };
    }
    return { text: "I couldn't match that to an order or a saree. Try a name and what happened, like “Anita paid by UPI”." };
  }

  // Examples with the names that are really waiting. A tap only writes them, so they can be changed first.
  const lane = (id: LaneId) => orders.find((o) => laneOf(o) === id && o.payment !== "price_needed");
  const some = sarees.find((s) => !s.hidden && s.price != null);
  const tries = [
    lane("collect") && `${firstName(lane("collect")!)} paid by UPI`,
    lane("pack") && `Sent ${firstName(lane("pack")!)}'s parcel `,
    lane("sent") && `${firstName(lane("sent")!)} got the saree`,
    some && `${some.name} stock ${(some.stock ?? 0) + 1}`,
    some && `${some.name} price ${some.price}`,
  ].filter((t): t is string => Boolean(t));

  const answer = (h: Heard | null) => {
    setHeard(h);
    if (!h) setText("");
  };
  return (
    <form
      className="dh-tell"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void run(async () => setHeard(await hear(text.trim())));
      }}
    >
      <Icon name="spark" />
      <input ref={field} aria-label="Tell me what happened" placeholder="Tell me what happened" value={text} onChange={(e) => (setText(e.target.value), setHeard(null))} maxLength={300} autoComplete="off" enterKeyHint="go" className="outline-none" />
      <button className="btn min-h-12 bg-sun px-5 text-navy-800 hover:bg-gold-300" disabled={busy}>
        {busy ? "Looking…" : "Do it"}
      </button>
      <div aria-live="polite" className="contents">
        {(heard || problem) && (
          <div className="dh-said">
            <span>{problem ?? heard!.text}</span>
            {heard?.choose ? (
              <span className="flex w-full flex-wrap gap-2">
                {heard.choose.map((c) => (
                  <button key={c.label} type="button" className="min-h-11 rounded-lg border-[1.5px] border-navy-800/30 px-4 pt-1 text-left text-[1.05rem] leading-snug hover:border-navy-800" onClick={() => setHeard(c.pick())}>
                    {c.label}
                  </button>
                ))}
              </span>
            ) : heard?.yes ? (
              <span className="dh-row flex gap-2">
                <button type="button" className={`dh-btn ${button.primary}`} disabled={busy} onClick={() => void run(heard.yes!).then((ok) => ok && answer(null))}>
                  Yes, do it
                </button>
                <button type="button" className={`dh-btn ${button.quiet}`} onClick={() => answer(null)}>
                  No
                </button>
              </span>
            ) : (
              <button type="button" className={textButton} onClick={() => (setHeard(null), field.current?.focus())}>
                Change it
              </button>
            )}
          </div>
        )}
      </div>
      {!heard && !problem && tries.length > 0 && (
        <div className="dh-tries" role="group" aria-label="Examples">
          {tries.map((t) => (
            <button
              key={t}
              type="button"
              className="min-h-11"
              onClick={() => {
                setText(t);
                field.current?.focus();
              }}
            >
              {t.trim()}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
