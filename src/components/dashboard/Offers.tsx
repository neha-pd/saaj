"use client";

import { useCallback, useEffect, useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { api, messageOf } from "@/lib/shop-api";
import { dateRange } from "@/lib/site-content";
import { Daily } from "./Daily";
import { go } from "./Dashboard";
import { useDesk } from "./desk";
import { Icon } from "./icons";
import type { OfferReport, OfferRow, VoucherSet } from "./types";
import { ConfirmButton, CopyButton, Field, Panel, Problem, ago, button, choice, downloadCsv, input, inr, textButton, useAction, wa } from "./ui";

const WHO: { id: OfferRow["audience"]; label: string; hint: string }[] = [
  { id: "everyone", label: "Everyone", hint: "Anyone can use it." },
  { id: "first", label: "First order", hint: "Works once per mobile number, on someone’s first order." },
  { id: "second", label: "Second order", hint: "Shown in the account of someone who has ordered once." },
  { id: "regular", label: "Regulars", hint: "Shown in the account of someone who has ordered three times or more." },
];
const COLOUR: Record<OfferRow["audience"], string> = { everyone: "bg-sky", first: "bg-mint", second: "bg-sun", regular: "bg-blush" };
const STATE: Record<OfferRow["state"], string> = { on: "On", off: "Switched off", ended: "Ended", "starts later": "Starts later", "used up": "Used up" };

const worth = (o: Pick<OfferRow, "percent" | "amount">) => (o.percent != null ? `${o.percent}% off` : `${inr(o.amount!)} off`);
const until = (day: string) => dateRange({ startsOn: day, endsOn: day });
const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;
/** The limits of a code, in words. */
const rules = (o: OfferRow) =>
  // A set's own words already say "on ₹900 or more".
  [o.minTotal > 0 && !o.title.includes(inr(o.minTotal)) && `from ${inr(o.minTotal)}`, o.maxDiscount && `at most ${inr(o.maxDiscount)} off`, o.startsOn && o.state === "starts later" && `from ${until(o.startsOn)}`, o.endsOn && !o.over && `until ${until(o.endsOn)}`, o.perPerson === 1 && !o.batch && "once per customer"].filter(Boolean).join(", ");
const linkOf = (code: string) => `${window.location.origin}/?code=${code}`;

type SetRow = { name: string; codes: OfferRow[]; used: number; sales: number; given: number; newCustomers: number; opened: number; left: number; on: boolean };
function setsOf(codes: OfferRow[]): SetRow[] {
  const sets = new Map<string, OfferRow[]>();
  for (const c of codes) if (c.batch) sets.set(c.batch, [...(sets.get(c.batch) ?? []), c]);
  const sum = (list: OfferRow[], k: "used" | "sales" | "given" | "newCustomers" | "opened") => list.reduce((n, c) => n + c[k], 0);
  return [...sets].map(([name, list]) => ({ name, codes: list, used: sum(list, "used"), sales: sum(list, "sales"), given: sum(list, "given"), newCustomers: sum(list, "newCustomers"), opened: sum(list, "opened"), left: list.filter((c) => c.state === "on").length, on: list.some((c) => c.active) }));
}

export function Offers() {
  const [days, setDays] = useState<30 | 90>(30);
  const [report, setReport] = useState<OfferReport | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [form, setForm] = useState<OfferRow | "offer" | "vouchers" | null>(null);
  const [looking, setLooking] = useState<string | null>(null);
  const { busy, problem, run } = useAction();
  const load = useCallback(() => api<OfferReport>(`admin/offers?days=${days}`).then(setReport, (e) => setFailed(messageOf(e))), [days]);
  useEffect(() => void load(), [load]);

  if (failed) return <Problem>{failed}</Problem>;
  if (!report) return <p className="py-10 text-center text-ink-soft" role="status">Opening vouchers…</p>;
  const done = () => (setForm(null), void load());
  if (form === "vouchers") return <VoucherForm onDone={done} />;
  if (form) return <OfferForm entry={form === "offer" ? undefined : form} onDone={done} />;

  const offers = report.codes.filter((c) => !c.batch);
  const sets = setsOf(report.codes);
  const { totals } = report;
  const change = (path: string, method: string, body?: unknown) => run(async () => (await api(path, { method, body }), await load()));

  return (
    <>
      {(totals.used > 0 || report.codes.some((c) => c.used > 0)) && (
        <section aria-label="Results" className="mb-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[1.45rem]">What codes brought in</h2>
            <div role="group" aria-label="Period" className="flex gap-2">
              {([30, 90] as const).map((d) => <button key={d} type="button" aria-pressed={days === d} className={choice(days === d)} onClick={() => setDays(d)}>Last {d} days</button>)}
            </div>
          </div>
          <Totals t={totals} />
          {totals.used > 0 && (
            <div className="dh-box">
              <h3 className="mb-3 text-[1.15rem]">Orders with a code, each day</h3>
              <Daily days={report.daily.map((d) => ({ day: d.day, count: d.used }))} words={["order", "orders"]} />
            </div>
          )}
        </section>
      )}

      <h2 className="mb-3 text-[1.45rem]">Offers</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {offers.map((o) => (
          <article key={o.code} className={`flex flex-col gap-3 rounded-xl p-5 ${o.state === "on" || o.state === "starts later" ? COLOUR[o.audience] : "bg-ivory-200"}`}>
            <div>
              <p className="flex items-start justify-between gap-3 font-semibold">
                {o.phone ? `Only for ${o.phone}` : WHO.find((w) => w.id === o.audience)!.label}
                <span className="shrink-0 rounded-[5px] bg-white px-2.5 pt-1 pb-px text-[0.95rem] leading-snug font-bold">{STATE[o.state]}</span>
              </p>
              <h3 className="mt-1 text-[2.2rem]">{worth(o)}</h3>
              <p className="mt-2">{o.title}</p>
              <p className="mt-1">Code <b className="select-all">{o.code}</b>{!o.onSite && ", not shown on the website"}</p>
              {rules(o) && <p className="mt-1 leading-snug first-letter:uppercase">{rules(o)}</p>}
              <p className="mt-3 border-t border-navy-800/20 pt-3 leading-snug">
                Used <b>{times(o.used)}</b>{o.maxUses != null && ` of ${o.maxUses}`}
                {o.used > 0 && <>, <b>{inr(o.sales)}</b> in sales for {inr(o.given)} off</>}
              </p>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2 [&_.btn-outline]:!px-4">
              <button type="button" className={button.quiet} onClick={() => setLooking(o.code)}>Results</button>
              <button type="button" className={button.quiet} onClick={() => setForm(o)}>Change</button>
              {!o.over && <button type="button" className={button.quiet} disabled={busy} onClick={() => void change("admin/offers", "POST", { code: o.code, active: !o.active })}>{o.active ? "Switch off" : "Switch on"}</button>}
              <ConfirmButton label="Delete" ask={`Delete ${o.code}? Orders that used it keep their discount, but its results go. Switching it off keeps them.`} yes="Delete" disabled={busy} onYes={() => void change(`admin/offers/${o.code}`, "DELETE")} />
            </div>
          </article>
        ))}
        <button type="button" className="dh-addcard !min-h-44" onClick={() => setForm("offer")}>
          <Icon name="plus" size={36} />
          New offer
          <span className="-mt-1 text-[0.95rem] font-normal text-ink-soft">One code for many people</span>
        </button>
      </div>

      <h2 className="mt-8 mb-3 text-[1.45rem]">Vouchers that work once</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sets.map((s) => (
          <article key={s.name} className={`flex flex-col gap-3 rounded-xl p-5 ${s.left ? "bg-white" : "bg-ivory-200"}`}>
            <div>
              <h3 className="text-[1.5rem] break-words">{s.name}</h3>
              <p className="mt-1.5">{s.codes[0].title}{s.codes[0].endsOn && `, ${s.codes[0].over ? "ended" : "until"} ${until(s.codes[0].endsOn)}`}</p>
              <p className="mt-4 leading-snug"><b>{s.used}</b> of {s.codes.length} used{!s.on && ", switched off"}</p>
              <span aria-hidden className="mt-1.5 block h-3 overflow-hidden rounded-full bg-ivory-200 outline outline-navy-800/15"><i className="block h-full bg-navy-800" style={{ width: `${(s.used / s.codes.length) * 100}%` }} /></span>
              <p className="mt-2.5 leading-snug text-ink-soft">{s.used ? `${inr(s.sales)} in sales for ${inr(s.given)} off, ${s.newCustomers} new ${s.newCustomers === 1 ? "customer" : "customers"}` : s.opened ? `Links opened ${times(s.opened)}` : "Nobody has used one yet."}</p>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2 [&_.btn-outline]:!px-4">
              <button type="button" className={button.quiet} onClick={() => setLooking(s.name)}>Vouchers and results</button>
              <button type="button" className={button.quiet} disabled={busy} onClick={() => void change("admin/vouchers", "PATCH", { set: s.name, active: !s.on })}>{s.on ? "Switch off" : "Switch on"}</button>
              {s.used < s.codes.length && <ConfirmButton label="Delete unused" ask={`Delete the ${s.codes.length - s.used} vouchers in “${s.name}” that nobody used? People who have one can't use it any more.`} yes="Delete" disabled={busy} onYes={() => void change("admin/vouchers", "PATCH", { set: s.name, deleteUnused: true })} />}
            </div>
          </article>
        ))}
        <button type="button" className="dh-addcard !min-h-44" onClick={() => setForm("vouchers")}>
          <Icon name="plus" size={36} />
          New vouchers
          <span className="-mt-1 text-[0.95rem] font-normal text-ink-soft">For a stall, or as a gift for a customer</span>
        </button>
      </div>
      <div className="mt-4 empty:hidden"><Problem>{problem}</Problem></div>
      <Results of={looking} onClose={() => setLooking(null)} />
    </>
  );
}

function Totals({ t }: { t: OfferReport["totals"] }) {
  const box = (value: string, label: string, more: string, colour: string) => (
    <div className="flex flex-col" style={{ "--b": colour } as React.CSSProperties}>
      <dd className="text-[clamp(1.7rem,2.6vw,2.5rem)] leading-none font-extrabold tracking-tight">{value}</dd>
      <dt className="order-last mt-1.5 leading-snug">{label}<span className="block font-normal">{more}</span></dt>
    </div>
  );
  return (
    <dl className="dh-big3">
      {box(String(t.used), t.used === 1 ? "order with a code" : "orders with a code", t.allOrders ? `of ${t.allOrders} orders in all` : "", "var(--mint)")}
      {box(inr(t.sales), "in sales", `${inr(t.received)} of it paid`, "var(--sun)")}
      {box(inr(t.given), "given off", t.sales + t.given ? `${Math.round((t.given / (t.sales + t.given)) * 100)}% of the full price` : "", "var(--blush)")}
      {box(String(t.newCustomers), t.newCustomers === 1 ? "new customer" : "new customers", "Their first order with us", "var(--blue)")}
    </dl>
  );
}

/** Everything about one code or one set: the numbers, the vouchers to hand out, and the orders. */
function Results({ of, onClose }: { of: string | null; onClose: () => void }) {
  const [data, setData] = useState<{ of: string; report: OfferReport } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const desk = useDesk();
  useEffect(() => {
    if (!of) return;
    let live = true;
    api<OfferReport>(`admin/offers?days=90&of=${encodeURIComponent(of)}`).then((report) => live && (setData({ of, report }), setProblem(null)), (e) => live && setProblem(messageOf(e)));
    return () => void (live = false);
  }, [of]);
  const report = data?.of === of ? data?.report : undefined;
  const codes = report?.codes ?? [];
  const set = codes[0]?.batch ? codes : null;
  const sum = (k: "opened" | "tried" | "refused" | "used" | "sales" | "given" | "newCustomers" | "received") => codes.reduce((n, c) => n + c[k], 0);
  const steps = [["Links opened", sum("opened")], ["Tried in the bag", sum("tried")], ["Used in an order", sum("used")]] as const;
  const most = Math.max(1, ...steps.map(([, n]) => n));
  return (
    <Overlay open={of !== null} onClose={onClose} label={of ?? "Results"} variant="right" className="!max-w-2xl bg-ivory-100">
      <div className="grid gap-4 p-5 pb-10">
        <header className="pr-12">
          <h2 className="text-[1.9rem] break-words">{of}</h2>
          {codes[0] && <p className="mt-1.5 leading-snug text-ink-soft">{[codes[0].title, set ? "" : STATE[codes[0].state], rules(codes[0])].filter(Boolean).join(", ")}</p>}
        </header>
        <Problem>{problem}</Problem>
        {!report && !problem && <p role="status">Opening…</p>}
        {report && (
          <>
            <Totals t={{ used: sum("used"), sales: sum("sales"), given: sum("given"), received: sum("received"), newCustomers: sum("newCustomers"), allOrders: 0 }} />
            <section className="dh-box">
              <h3 className="mb-2 text-[1.2rem]">From link to order</h3>
              <ul>
                {steps.map(([label, n]) => (
                  <li key={label} className="dh-hb leading-snug"><span>{label}</span><i aria-hidden style={{ "--v": `${(n / most) * 100}%` } as React.CSSProperties} /><span>{n}</span></li>
                ))}
              </ul>
              {sum("refused") > 0 && <p className="mt-2 text-ink-soft">Refused {times(sum("refused"))}: too small an order, wrong number, or already used.</p>}
            </section>
            {report.totals.used > 0 && (
              <section className="dh-box !mt-0">
                <h3 className="mb-3 text-[1.2rem]">Orders, last 90 days</h3>
                <Daily days={report.daily.map((d) => ({ day: d.day, count: d.used }))} words={["order", "orders"]} />
              </section>
            )}
            {!set && codes[0]?.state === "on" && <div className="flex flex-wrap gap-2"><CopyButton text={linkOf(codes[0].code)} label="Copy link with the code in it" /><PosterButton o={codes[0]} /></div>}
            {set && <Vouchers name={of!} title={set[0].title} endsOn={set[0].endsOn} list={set.map((c) => ({ code: c.code, phone: c.phone, state: c.state }))} />}
            {report.orders.length > 0 && (
              <section className="dh-box !mt-0">
                <h3 className="mb-1 text-[1.2rem]">Latest orders</h3>
                <ul className="divide-y divide-sand-300">
                  {report.orders.map((o) => (
                    <li key={o.number} className="flex items-center justify-between gap-3 py-2.5">
                      <button type="button" className={`${textButton} min-w-0`} onClick={() => (onClose(), desk.see(o.number))}>{o.number}, {o.customer}</button>
                      <span className="shrink-0 text-right leading-snug"><b>{inr(o.total)}</b><span className="block text-[0.95rem] text-ink-soft">{inr(o.given)} off, {ago(o.at)}</span></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </Overlay>
  );
}

const PosterButton = ({ o }: { o: OfferRow }) => (
  <button type="button" className={button.quiet} onClick={() => go({ tab: "posters", view: null, kind: "offer", title: o.title, highlight: worth(o), line: `Code ${o.code}`, endsOn: o.endsOn })}>
    Make a poster
  </button>
);

type Slip = { code: string; phone?: string; name?: string; state?: OfferRow["state"] };

/** The vouchers of a set, ready to send, copy or print. */
function Vouchers({ name, title, endsOn, list }: { name: string; title: string; endsOn: string; list: Slip[] }) {
  const till = endsOn ? ` Use it by ${until(endsOn)}.` : "";
  const text = (v: Slip) => `Namaste${v.name ? ` ${v.name.split(" ")[0]}` : ""}! A gift from SAAJ: ${title}. Your code is ${v.code}, and this link has it filled in: ${linkOf(v.code)}${till}`;
  const print = () => {
    const page = window.open("", "_blank");
    if (!page) return;
    const doc = page.document;
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    doc.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{margin:10mm}body{margin:0;font:14px/1.35 Arial,sans-serif;color:#10233f}main{display:grid;grid-template-columns:1fr 1fr;gap:5mm}div{break-inside:avoid;border:1.5px solid #b88a35;border-radius:3mm;padding:6mm;text-align:center;outline:1px solid #dfc07a;outline-offset:-2.5mm}b{display:block;font:400 26px/1.1 Georgia,serif;letter-spacing:2px}h2{margin:3mm 0 2mm;font:400 23px/1.15 Georgia,serif;color:#a01050}code{display:inline-block;margin:2mm 0;padding:2mm 4mm;border:1.5px dashed #10233f;border-radius:1.5mm;font:700 19px/1 Menlo,monospace;letter-spacing:1px}p{margin:1mm 0}</style></head><body><main>${list.filter((v) => !v.state || v.state === "on").map((v) => `<div><b>SAAJ</b><h2>${esc(title)}</h2><code>${v.code}</code><p>Type it at checkout on ${esc(window.location.host)}</p>${endsOn ? `<p>Until ${esc(until(endsOn))}. Works once.</p>` : "<p>Works once.</p>"}</div>`).join("")}</main></body></html>`);
    doc.close();
    page.focus();
    page.print();
  };
  return (
    <section className="dh-box !mt-0">
      <h3 className="mb-3 text-[1.2rem]">The vouchers</h3>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className={button.quiet} onClick={print}>Print them</button>
        <CopyButton text={list.map((v) => v.code).join("\n")} label="Copy all codes" />
        <button type="button" className={button.quiet} onClick={() => downloadCsv(`${name}.csv`, [["Code", "Link", "Customer", "Mobile", "Status"], ...list.map((v) => [v.code, linkOf(v.code), v.name ?? "", v.phone ?? "", v.state ? STATE[v.state] : "On"])])}>Download list</button>
      </div>
      <ul className="max-h-[26rem] divide-y divide-sand-300 overflow-y-auto rounded-lg border-[1.5px] border-sand-300">
        {list.map((v) => {
          const open = !v.state || v.state === "on";
          return (
            <li key={v.code} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
              <span className={`min-w-0 leading-snug ${open ? "" : "text-ink-soft"}`}>
                <b className="select-all">{v.code}</b>
                <span className="block text-[0.95rem] text-ink-soft">{[v.name || v.phone, v.name && v.phone, v.state ? STATE[v.state] : ""].filter(Boolean).join(", ")}</span>
              </span>
              {open && (v.phone ? <a className={button.whatsapp} href={wa(v.phone, text(v))} target="_blank" rel="noopener noreferrer">Send</a> : <CopyButton text={text(v)} label="Copy message" />)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------------------- forms */

const whole = (f: FormData, k: string) => (String(f.get(k) ?? "").trim() === "" ? null : Math.round(Number(f.get(k))));
const num = (id: string, name: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input id={id} name={name} type="number" inputMode="numeric" min={1} step={1} className={input} {...more} />;

/** How much a code takes off, and when. The same for offers and vouchers. */
function Worth({ entry, rupees = false }: { entry?: OfferRow; rupees?: boolean }) {
  const [unit, setUnit] = useState<"percent" | "amount">(rupees || entry?.amount != null ? "amount" : "percent");
  return (
    <>
      <Field label="How much off">{(id) => num(id, "value", { required: true, max: unit === "percent" ? 90 : undefined, defaultValue: entry?.percent ?? entry?.amount ?? "" })}</Field>
      <Field label="Counted in">
        {(id) => (
          <select id={id} name="unit" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className={input}>
            <option value="percent">Percent</option>
            <option value="amount">Rupees</option>
          </select>
        )}
      </Field>
      <Field label="Only for orders from (₹, optional)">{(id) => num(id, "minTotal", { min: 0, defaultValue: entry?.minTotal || "" })}</Field>
      {unit === "percent" && <Field label="At most this much off (₹, optional)">{(id) => num(id, "maxDiscount", { defaultValue: entry?.maxDiscount ?? "" })}</Field>}
      <Field label="First day (optional)">{(id) => <input id={id} name="startsOn" type="date" defaultValue={entry?.startsOn} className={input} />}</Field>
      <Field label="Last day (optional)">{(id) => <input id={id} name="endsOn" type="date" defaultValue={entry?.endsOn} className={input} />}</Field>
    </>
  );
}
const worthOf = (f: FormData) => {
  const percent = f.get("unit") === "percent";
  return { percent: percent ? whole(f, "value") : null, amount: percent ? null : whole(f, "value"), minTotal: whole(f, "minTotal") ?? 0, maxDiscount: percent ? whole(f, "maxDiscount") : null, startsOn: String(f.get("startsOn") ?? ""), endsOn: String(f.get("endsOn") ?? "") };
};

function OfferForm({ entry, onDone }: { entry?: OfferRow; onDone: () => void }) {
  const [who, setWho] = useState<OfferRow["audience"]>(entry?.audience ?? "first");
  const { busy, problem, run } = useAction();
  return (
    <div className="max-w-3xl">
      <Panel title={entry ? `Change ${entry.code}` : "New offer"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => {
              await api("admin/offers", { body: { code: entry?.code ?? f.get("code"), title: f.get("title"), ...worthOf(f), audience: who, maxUses: whole(f, "maxUses"), perPerson: f.has("once") ? 1 : null, onSite: f.has("onSite"), active: entry?.active ?? true } });
              onDone();
            });
          }}
        >
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Code" hint="What the customer types. Letters and numbers.">
              {(id) => <input id={id} name="code" required minLength={3} maxLength={20} pattern="[A-Za-z0-9]+" disabled={Boolean(entry)} defaultValue={entry?.code} placeholder="WELCOME10" autoCapitalize="characters" className={`${input} uppercase placeholder:normal-case`} />}
            </Field>
            <Field label="What the customer reads">{(id) => <input id={id} name="title" required minLength={3} maxLength={80} defaultValue={entry?.title} placeholder="10% off your first saree" className={input} />}</Field>
            <Worth entry={entry} />
            <Field label="Stop after this many orders (optional)">{(id) => num(id, "maxUses", { defaultValue: entry?.maxUses ?? "" })}</Field>
          </div>
          <div role="group" aria-label="Who can use it">
            <p className="field-label">Who can use it</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {WHO.map((w) => <button key={w.id} type="button" aria-pressed={who === w.id} onClick={() => setWho(w.id)} className={choice(who === w.id)}>{w.label}</button>)}
            </div>
            <p className="mt-1.5 text-[0.95rem] text-ink-soft">{WHO.find((w) => w.id === who)!.hint}</p>
          </div>
          <div>
            <Tick name="once" on={entry?.perPerson === 1}>Each customer can use it only once</Tick>
            <Tick name="onSite" on={entry?.onSite ?? true}>Show the code on the website. Without this, only people you give it to know it</Tick>
          </div>
          <Problem>{problem}</Problem>
          <div className="flex gap-2">
            <button className={`${button.primary} flex-1`} disabled={busy}>{entry ? "Save" : "Start this offer"}</button>
            <button type="button" className={button.quiet} onClick={onDone}>Cancel</button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

const Tick = ({ name, on, children }: { name: string; on: boolean; children: React.ReactNode }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3 leading-snug">
    <input type="checkbox" name={name} defaultChecked={on} className="size-5 shrink-0 accent-navy-800" />
    {children}
  </label>
);

const FOR = [
  { id: "loose", label: "To hand out", hint: "Each code works once, for whoever has it. Print them, or send them one by one." },
  { id: "one", label: "One customer", hint: "Only this mobile number can use it. It also shows in their account." },
  { id: "group", label: "A group", hint: "One voucher for every customer in the group. Only their own mobile number can use it." },
] as const;

function VoucherForm({ onDone }: { onDone: () => void }) {
  const [who, setWho] = useState<(typeof FOR)[number]["id"]>("loose");
  const [made, setMade] = useState<VoucherSet | null>(null);
  const { busy, problem, run } = useAction();
  if (made) {
    return (
      <div className="grid max-w-3xl gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[1.6rem]">{made.vouchers.length === 1 ? "The voucher is ready" : `${made.vouchers.length} vouchers are ready`}</h2>
          <button type="button" className={button.primary} onClick={onDone}>Done</button>
        </div>
        <Vouchers name={made.set} title={made.title} endsOn={made.endsOn} list={made.vouchers} />
      </div>
    );
  }
  return (
    <div className="max-w-3xl">
      <Panel title="New vouchers">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => setMade(await api<VoucherSet>("admin/vouchers", { body: { name: f.get("name"), prefix: f.get("prefix") ?? "", ...worthOf(f), ...(who === "loose" ? { count: whole(f, "count") ?? 1 } : who === "one" ? { phones: [f.get("phone")] } : { group: f.get("group") }) } })));
          }}
        >
          <div role="group" aria-label="Who are they for?">
            <p className="field-label">Who are they for?</p>
            <div className="grid grid-cols-3 gap-2">
              {FOR.map((w) => <button key={w.id} type="button" aria-pressed={who === w.id} onClick={() => setWho(w.id)} className={choice(who === w.id)}>{w.label}</button>)}
            </div>
            <p className="mt-1.5 text-[0.95rem] text-ink-soft">{FOR.find((w) => w.id === who)!.hint}</p>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Name for this set" hint="Only your team sees it. The results are kept under it.">{(id) => <input id={id} name="name" required minLength={2} maxLength={60} placeholder="Ponda stall, January" className={input} />}</Field>
            {who === "loose" && <Field label="How many">{(id) => num(id, "count", { required: true, max: 200, defaultValue: 20 })}</Field>}
            {who === "one" && <Field label="Customer’s mobile number">{(id) => <input id={id} name="phone" type="tel" inputMode="tel" required className={input} />}</Field>}
            {who === "group" && (
              <Field label="Group">
                {(id) => (
                  <select id={id} name="group" defaultValue="regular" className={input}>
                    <option value="regular">Regulars (3 orders or more)</option>
                    <option value="second">Ordered twice</option>
                    <option value="first">Ordered once</option>
                    <option value="new">Joined, not ordered yet</option>
                    <option value="everyone">Everyone</option>
                  </select>
                )}
              </Field>
            )}
            <Worth rupees />
            <Field label="Codes start with (optional)" hint="For example PONDA. The rest is made by itself.">{(id) => <input id={id} name="prefix" maxLength={8} pattern="[A-Za-z0-9]{2,8}" autoCapitalize="characters" className={`${input} uppercase`} />}</Field>
          </div>
          <Problem>{problem}</Problem>
          <div className="flex gap-2">
            <button className={`${button.primary} flex-1`} disabled={busy}>{busy ? "Making them…" : "Make the vouchers"}</button>
            <button type="button" className={button.quiet} onClick={onDone}>Cancel</button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
