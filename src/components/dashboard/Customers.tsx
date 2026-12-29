"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api, messageOf } from "@/lib/shop-api";
import { dateRange } from "@/lib/site-content";
import { go } from "./Dashboard";
import { PhotoButton } from "./PhotoButton";
import type { Group, MessageRow, OfferRow, Person } from "./types";
import { ConfirmButton, CopyButton, Field, Panel, Problem, button, choice, downloadCsv, input, inr, useAction, wa, when } from "./ui";

type Audience = "everyone" | Group;
const GROUPS: { id: Audience; label: string; one: string }[] = [
  { id: "everyone", label: "Everyone", one: "" },
  { id: "new", label: "Not ordered yet", one: "Not ordered yet" },
  { id: "first", label: "First time", one: "First time" },
  { id: "second", label: "Second time", one: "Second time" },
  { id: "regular", label: "Regulars (3+)", one: "Regular" },
];
type People = { counts: Record<Audience | "offers", number>; customers: Person[] };
const VIEWS = [
  { id: "people", label: "People" },
  { id: "offers", label: "Offers" },
  { id: "messages", label: "Messages" },
] as const;

export function Customers({ version }: { version: number }) {
  const wanted = useSearchParams().get("view");
  const view = VIEWS.find((v) => v.id === wanted)?.id ?? "people";
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-3xl">Customers</h1>
      <div role="group" aria-label="Customers" className="grid grid-cols-3 gap-2 sm:flex">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => go({ view: v.id === "people" ? null : v.id }, true)} className={`${choice(view === v.id)} sm:min-w-32`}>
            {v.label}
          </button>
        ))}
      </div>
      {view === "people" && <PeopleView version={version} />}
      {view === "offers" && <Offers />}
      {view === "messages" && <Messages />}
    </div>
  );
}

/* -------------------------------------------------------------------- people */

function PeopleView({ version }: { version: number }) {
  const [group, setGroup] = useState<Audience>("everyone");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<People | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSearch(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);
  useEffect(() => {
    const stop = new AbortController();
    api<People>(`admin/customers?${new URLSearchParams({ group, search })}`, { signal: stop.signal }).then(
      (d) => (setData(d), setProblem(null)),
      (e) => stop.signal.aborted || setProblem(messageOf(e)),
    );
    return () => stop.abort();
  }, [group, search, version]);

  return (
    <>
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <div className="flex w-max gap-2" role="group" aria-label="Show">
          {GROUPS.map((g) => (
            <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)} className={`min-h-11 rounded-full border px-4 text-[0.95rem] whitespace-nowrap ${group === g.id ? "border-navy-800 bg-navy-800 text-ivory-50" : "border-sand-300 bg-white text-navy-800 hover:border-navy-800"}`}>
              {g.label}
              {data && <span className={`ml-1.5 font-medium ${group === g.id ? "text-rose-200" : "text-rose-700"}`}>{data.counts[g.id]}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <input type="search" aria-label="Search customers" placeholder="Name, phone or email" value={typed} onChange={(e) => setTyped(e.target.value)} className={input} />
        <button
          type="button"
          className={button.quiet}
          disabled={!data?.customers.length}
          onClick={() =>
            downloadCsv(`saaj-customers-${new Date().toISOString().slice(0, 10)}.csv`, [
              ["Name", "Phone", "Email", "Orders", "Paid so far", "Last order", "Wants offers", "Note", "Since"],
              ...data!.customers.map((c) => [c.name, c.phone, c.email, c.orders, c.spent, c.lastOrder && when(c.lastOrder), c.wantsOffers ? "Yes" : "No", c.note, when(c.joinedAt)]),
            ])
          }
        >
          Download
        </button>
      </div>
      <Problem>{problem}</Problem>
      {!data ? (
        !problem && <p className="py-10 text-center text-ink-soft" role="status">Loading customers…</p>
      ) : data.customers.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-sand-300 px-4 py-14 text-center text-ink-soft">{search ? `Nobody matches “${search}”.` : "Nobody here yet. Everyone who orders or joins appears by themselves."}</p>
      ) : (
        <>
          <ul className="divide-y divide-sand-300/70 overflow-hidden rounded-2xl border border-sand-300 bg-white">
            {data.customers.map((c) => (
              <li key={c.id}>
                <button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)} className={`flex w-full items-start justify-between gap-3 p-4 text-left ${open === c.id ? "bg-ivory-100" : "hover:bg-ivory-50"}`}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-navy-800">{c.name || "No name yet"}</span>
                    <span className="block truncate text-ink-soft">{c.phone || c.email}</span>
                    {c.note && <span className="mt-0.5 block truncate text-sm text-ink-soft">{c.note}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-medium">{c.spent ? inr(c.spent) : ""}</span>
                    <span className="block text-ink-soft">{c.orders ? `${c.orders} ${c.orders === 1 ? "order" : "orders"}` : "Not ordered yet"}</span>
                    {c.wantsOffers && <span className="block text-sm text-[#17603c]">Yes to offers</span>}
                  </span>
                </button>
                {open === c.id && <PersonDetail person={c} onNote={(note) => setData((d) => d && { ...d, customers: d.customers.map((x) => (x.id === c.id ? { ...x, note } : x)) })} />}
              </li>
            ))}
          </ul>
          {data.customers.length === 300 && <p className="text-center text-ink-soft">These are the 300 most recent. Search to find others.</p>}
        </>
      )}
    </>
  );
}

function PersonDetail({ person: c, onNote }: { person: Person; onNote: (note: string) => void }) {
  const { busy, problem, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const first = c.name.split(" ")[0];
  return (
    <div className="space-y-4 border-t border-sand-300/70 bg-ivory-100 px-4 pt-3 pb-4">
      <p className="text-ink-soft">
        {[c.phone && c.email, `With us since ${when(c.joinedAt).split(",")[0]}`, c.lastOrder && `last order ${when(c.lastOrder).split(",")[0]}`, c.hasAccount ? "has an account" : "ordered without an account"].filter(Boolean).join(" · ")}
      </p>
      <div className="flex flex-wrap items-start gap-2">
        {c.phone && (
          <a className={button.whatsapp} href={wa(c.phone, `Namaste ${first}, this is SAAJ. `)} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
        )}
        {c.orders > 0 && (
          <button type="button" className={button.quiet} onClick={() => go({ tab: null, view: null, queue: null, q: c.phone || c.name })}>
            See their orders
          </button>
        )}
        {c.phone && (
          <ConfirmButton
            label="New PIN"
            ask={`Make a new PIN for ${first || "this customer"}? Do this only when they wrote from their own WhatsApp number. Their old PIN stops working.`}
            yes="Make a new PIN"
            disabled={busy}
            onYes={() => void run(async () => setPin((await api<{ pin: string }>(`admin/customers/${c.id}/pin`, { body: {} })).pin))}
          />
        )}
      </div>
      {pin && (
        <div className="space-y-2 rounded-2xl border border-dashed border-gold-500 bg-white p-4">
          <p>
            New PIN: <strong className="text-xl tracking-widest text-navy-800 select-all">{pin}</strong>
          </p>
          <a className={button.whatsapp} href={wa(c.phone, `Namaste ${first}, your new SAAJ PIN is ${pin}. You can sign in with your mobile number and this PIN at ${window.location.origin}/account/ and change it there.`)} target="_blank" rel="noopener noreferrer">
            Send it on WhatsApp
          </a>
        </div>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const note = String(new FormData(e.currentTarget).get("note")).trim();
          void run(async () => {
            await api(`admin/customers/${c.id}`, { method: "PATCH", body: { note } });
            onNote(note);
            setSaved(true);
          });
        }}
      >
        <Field label="Note for the team" hint="Only the team sees this.">
          {(id) => <textarea id={id} name="note" rows={2} maxLength={600} defaultValue={c.note} onChange={() => setSaved(false)} placeholder="Likes soft cotton, buys for Diwali" className={input} />}
        </Field>
        <button className={button.quiet} disabled={busy}>{saved ? "Saved" : "Save note"}</button>
      </form>
      <Problem>{problem}</Problem>
    </div>
  );
}

/* -------------------------------------------------------------------- offers */

const WHO: { id: OfferRow["audience"]; label: string; hint: string }[] = [
  { id: "everyone", label: "Everyone", hint: "Shown on every saree’s page." },
  { id: "first", label: "First order", hint: "Shown on every saree’s page. Works once per mobile number." },
  { id: "second", label: "Second order", hint: "Shown in the account of someone who has ordered once." },
  { id: "regular", label: "Regulars", hint: "Shown in the account of someone who has ordered three times or more." },
];

function Offers() {
  const [list, setList] = useState<OfferRow[] | null>(null);
  const [editing, setEditing] = useState<OfferRow | "new" | null>(null);
  const [who, setWho] = useState<OfferRow["audience"]>("first");
  const { busy, problem, run } = useAction();
  useEffect(() => void api<OfferRow[]>("admin/offers").then(setList, () => setList([])), []);
  if (!list) return <p className="py-10 text-center text-ink-soft" role="status">Opening offers…</p>;
  const entry = editing === "new" ? undefined : (editing ?? undefined);

  if (editing) {
    return (
      <Panel title={entry ? `Change ${entry.code}` : "New offer"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const n = (k: string) => (String(f.get(k) ?? "").trim() === "" ? null : Math.round(Number(f.get(k))));
            const percent = f.get("unit") === "percent";
            void run(async () => {
              setList(await api<OfferRow[]>("admin/offers", { body: { code: entry?.code ?? f.get("code"), title: f.get("title"), percent: percent ? n("value") : null, amount: percent ? null : n("value"), minTotal: n("minTotal") ?? 0, audience: who, endsOn: f.get("endsOn"), active: true } }));
              setEditing(null);
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" hint="What the customer types. Letters and numbers.">
              {(id) => <input id={id} name="code" required minLength={3} maxLength={20} pattern="[A-Za-z0-9]+" disabled={Boolean(entry)} defaultValue={entry?.code} placeholder="WELCOME10" autoCapitalize="characters" className={`${input} uppercase disabled:bg-ivory-200`} />}
            </Field>
            <Field label="What the customer reads">{(id) => <input id={id} name="title" required minLength={3} maxLength={80} defaultValue={entry?.title} placeholder="10% off your first saree" className={input} />}</Field>
            <Field label="How much off">{(id) => <input id={id} name="value" type="number" inputMode="numeric" min={1} step={1} required defaultValue={entry?.percent ?? entry?.amount ?? ""} className={input} />}</Field>
            <Field label="Counted in">
              {(id) => (
                <select id={id} name="unit" defaultValue={entry?.amount != null ? "amount" : "percent"} className={input}>
                  <option value="percent">Percent</option>
                  <option value="amount">Rupees</option>
                </select>
              )}
            </Field>
            <Field label="Only for orders from (₹, optional)">{(id) => <input id={id} name="minTotal" type="number" inputMode="numeric" min={0} step={1} defaultValue={entry?.minTotal || ""} className={input} />}</Field>
            <Field label="Last day (optional)">{(id) => <input id={id} name="endsOn" type="date" defaultValue={entry?.endsOn} className={input} />}</Field>
          </div>
          <div role="group" aria-label="Who can use it">
            <p className="mb-1 text-sm text-navy-800">Who can use it</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {WHO.map((w) => (
                <button key={w.id} type="button" aria-pressed={who === w.id} onClick={() => setWho(w.id)} className={choice(who === w.id)}>
                  {w.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-sm text-ink-soft">{WHO.find((w) => w.id === who)!.hint}</p>
          </div>
          <Problem>{problem}</Problem>
          <div className="flex gap-2">
            <button className={`${button.primary} flex-1`} disabled={busy}>{entry ? "Save" : "Start this offer"}</button>
            <button type="button" className={button.quiet} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      </Panel>
    );
  }
  const start = (o: OfferRow | "new") => {
    setWho(o === "new" ? "first" : o.audience);
    setEditing(o);
  };
  return (
    <Panel title="Offers" action={<button type="button" className={button.primary} onClick={() => start("new")}>New offer</button>}>
      {list.length === 0 ? (
        <p className="text-ink-soft">No offers yet. A small welcome offer for a first order is a good way to start.</p>
      ) : (
        <ul className="divide-y divide-sand-300/70">
          {list.map((o) => (
            <li key={o.code} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0">
              <div>
                <p className="font-medium text-navy-800">
                  {o.code} <span className="font-normal text-ink-soft">{o.percent != null ? `${o.percent}% off` : `${inr(o.amount!)} off`}</span>
                </p>
                <p>{o.title}</p>
                <p className={`text-sm ${o.active && !o.over ? "text-[#17603c]" : "text-ink-soft"}`}>
                  {[o.over ? "Ended" : o.active ? "On" : "Switched off", WHO.find((w) => w.id === o.audience)!.label.toLowerCase(), o.minTotal > 0 && `from ${inr(o.minTotal)}`, o.endsOn && !o.over && `until ${dateRange({ startsOn: o.endsOn, endsOn: o.endsOn })}`, `used ${o.used} ${o.used === 1 ? "time" : "times"}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <button type="button" className={button.quiet} onClick={() => start(o)}>Change</button>
                {!o.over && (
                  <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => setList(await api<OfferRow[]>("admin/offers", { body: { ...o, active: !o.active } })))}>
                    {o.active ? "Switch off" : "Switch on"}
                  </button>
                )}
                <ConfirmButton label="Delete" ask={`Delete ${o.code}? Orders that used it keep their discount.`} yes="Delete" disabled={busy} onYes={() => void run(async () => setList(await api<OfferRow[]>(`admin/offers/${o.code}`, { method: "DELETE" })))} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ messages */

type Sent = { canEmail: boolean; messages: MessageRow[] };

function Messages() {
  const [way, setWay] = useState<"whatsapp" | "email">("whatsapp");
  const [audience, setAudience] = useState<Audience>("everyone");
  const [people, setPeople] = useState<{ group: Audience; list: Person[] } | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [body, setBody] = useState("");
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    api<People>(`admin/customers?group=${audience}`).then((d) => live && setPeople({ group: audience, list: d.customers.filter((c) => c.wantsOffers) }), () => {});
    return () => void (live = false);
  }, [audience]);
  useEffect(() => void api<Sent>("admin/messages").then(setSent, () => {}), []);
  const said = people?.group === audience ? people.list : null;
  const to = said?.filter((c) => (way === "email" ? c.email : c.phone)) ?? [];
  const label = (g: Audience) => GROUPS.find((x) => x.id === g)!.label;
  const named = (c: Person) => body.replaceAll("{name}", c.name.split(" ")[0] || "there");

  return (
    <>
      <Panel title="Write to customers">
        <div className="space-y-4">
          <div role="group" aria-label="Send by" className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={way === "whatsapp"} onClick={() => setWay("whatsapp")} className={choice(way === "whatsapp")}>WhatsApp</button>
            <button type="button" aria-pressed={way === "email"} onClick={() => setWay("email")} className={choice(way === "email")}>Email</button>
          </div>
          <Field label="To">
            {(id) => (
              <select id={id} value={audience} onChange={(e) => (setAudience(e.target.value as Audience), setDone([]))} className={input}>
                {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
            )}
          </Field>
          <p className="!mt-2 text-sm text-ink-soft" aria-live="polite">{said ? `${to.length} of them said yes to offers and gave ${way === "email" ? "an email" : "a mobile number"}. Nobody else gets it.` : "Counting…"}</p>
          {way === "email" ? (
            sent && !sent.canEmail ? (
              <p className="rounded-xl bg-ivory-100 px-4 py-3">Email to customers needs Resend and your own domain. Set both up in Settings, under “Email for every new order”. Until then, WhatsApp works.</p>
            ) : (
              <EmailForm audience={audience} count={to.length} onSent={setSent} />
            )
          ) : (
            <>
              <Field label="Message" hint="{name} becomes each person’s first name.">
                {(id) => <textarea id={id} rows={5} maxLength={1500} value={body} onChange={(e) => (setBody(e.target.value), setDone([]))} placeholder={"Namaste {name}, new handloom sarees have just arrived at SAAJ. Would you like to see them?"} className={input} />}
              </Field>
              {body.trim().length > 4 && to.length > 0 && (
                <>
                  <ul className="divide-y divide-sand-300/70 rounded-2xl border border-sand-300">
                    {to.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate text-navy-800">{c.name}</span>
                          <span className="block text-sm text-ink-soft">{c.phone}</span>
                        </span>
                        <a href={wa(c.phone, named(c))} target="_blank" rel="noopener noreferrer" onClick={() => setDone((d) => [...d, c.id])} className={done.includes(c.id) ? button.quiet : button.whatsapp}>
                          {done.includes(c.id) ? "Opened" : "Send"}
                        </a>
                      </li>
                    ))}
                  </ul>
                  <p className="text-sm text-ink-soft">WhatsApp opens with the message written. You press send there. This is free; bulk sending through WhatsApp is charged per message.</p>
                </>
              )}
              {to.length === 0 && said && <CopyButton text={`${window.location.origin}/account/`} label="Copy the join link to share" />}
            </>
          )}
        </div>
      </Panel>
      {sent && sent.messages.length > 0 && (
        <Panel title="Emails sent">
          <ul className="divide-y divide-sand-300/70">
            {sent.messages.map((m) => (
              <li key={m.id} className="py-3 first:pt-0">
                <p className="font-medium text-navy-800">{m.subject}</p>
                <p className="text-sm text-ink-soft">{[label(m.audience), when(m.createdAt), m.createdBy, `${m.sent} sent`, m.waiting > 0 && `${m.waiting} going out soon`, m.failed > 0 && `${m.failed} failed`].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function EmailForm({ audience, count, onSent }: { audience: Audience; count: number; onSent: (s: Sent) => void }) {
  const [photo, setPhoto] = useState("");
  const [done, setDone] = useState(false);
  const { busy, problem, run } = useAction();
  return (
    <form
      className="space-y-3"
      onChange={() => setDone(false)}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = Object.fromEntries(new FormData(form));
        void run(async () => {
          try {
            onSent(await api<Sent>("admin/messages", { body: { ...f, audience, photo } }));
          } catch (x) {
            throw x instanceof ApiError && x.code === "nobody" ? new Error("Nobody in this group has said yes to offers and given an email yet.") : x;
          }
          form.reset();
          setPhoto("");
          setDone(true);
        });
      }}
    >
      <Field label="Subject">{(id) => <input id={id} name="subject" required minLength={3} maxLength={120} placeholder="{name}, new sarees are here" className={input} />}</Field>
      <Field label="Message" hint="{name} becomes each person’s first name. A link to stop the emails is added by itself.">{(id) => <textarea id={id} name="body" required minLength={5} maxLength={3000} rows={6} className={input} />}</Field>
      <div className="flex items-center gap-3">
        {photo && <span className="relative h-24 w-20 overflow-hidden rounded-lg bg-ivory-200"><Image src={photo} alt="" fill sizes="80px" className="object-cover" /></span>}
        <PhotoButton label={photo ? "Change photo" : "Add a photo or poster"} onPhoto={setPhoto} />
        {photo && <button type="button" className={button.danger} onClick={() => setPhoto("")}>Remove</button>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Button (optional)">{(id) => <input id={id} name="linkLabel" maxLength={30} placeholder="See them" className={input} />}</Field>
        <Field label="Button opens">{(id) => <input id={id} name="link" maxLength={500} placeholder="/shop" className={input} />}</Field>
      </div>
      <Problem>{problem}</Problem>
      {done && <p role="status" className="text-[#17603c]">On its way. Up to 80 emails go out in a day, the rest follow by themselves.</p>}
      <button className={button.primary} disabled={busy || count === 0}>{busy ? "Sending…" : `Send to ${count}`}</button>
    </form>
  );
}
