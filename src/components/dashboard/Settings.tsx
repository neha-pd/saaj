"use client";

import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { AlertsPanel } from "./AlertsPanel";
import { Switch } from "./content-bits";
import { Passcode } from "./SignIn";
import type { Settings, Staff, Summary } from "./types";
import { ConfirmButton, CopyButton, Field, PageTitle, Panel, Problem, button, input, useAction, when } from "./ui";

export function SettingsView({ staff, closed, onChanged, onSignedOut }: { staff: Staff; closed: Summary["closed"]; onChanged: () => void; onSignedOut: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isOwner = staff.role === "owner";
  useEffect(() => void api<Settings>("admin/settings").then(setSettings, (e) => setProblem(messageOf(e))), []);

  return (
    <>
      <PageTitle title="Settings" line={`You are signed in as ${staff.name}.`}>
        <button
          type="button"
          className={button.quiet}
          onClick={async () => {
            await api("admin/session", { method: "DELETE" }).catch(() => {});
            onSignedOut();
          }}
        >
          Sign out
        </button>
      </PageTitle>
      <div className="mb-4 empty:hidden"><Problem>{problem}</Problem></div>
      <div className="dh-cols">
        <div className="grid min-w-0 gap-3.5">
          {isOwner && closed !== undefined && <ClosePanel key={closed?.since ?? "open"} closed={closed} onChanged={onChanged} />}
          {settings && isOwner && <ShopSettings settings={settings} onSaved={(s) => setSettings((now) => now && { ...now, ...s })} />}
          <AlertsPanel isOwner={isOwner} />
          {settings && <ChatPanel url={settings.geminiUrl} />}
        </div>
        <div className="grid min-w-0 gap-3.5">
          <OwnSignIn />
          {isOwner && <StaffPanel me={staff} />}
          {isOwner && <GooglePanel />}
        </div>
      </div>
    </>
  );
}

function ShopSettings({ settings, onSaved }: { settings: Settings; onSaved: (s: Partial<Settings>) => void }) {
  const { busy, problem, run } = useAction();
  const [saved, setSaved] = useState(false);
  const save = (body: Partial<Settings>) => run(async () => onSaved(await api<Settings>("admin/settings", { method: "PATCH", body })));
  return (
    <Panel title="Taking orders">
      <Switch on={settings.ordersOpen} label={settings.ordersOpen ? "The website is taking orders" : "Orders are paused"} disabled={busy} onChange={(ordersOpen) => void save({ ordersOpen })} />
      <p className="mt-0.5 mb-5 text-[0.95rem] leading-snug text-ink-soft">{settings.ordersOpen ? "Switch it off when you are away." : "Customers can still look around and write to you on WhatsApp."}</p>
      <form
        className="space-y-5"
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save({ paymentNote: String(f.get("paymentNote")), payDetails: String(f.get("payDetails")) }).then(setSaved);
        }}
      >
        <Field label="How customers pay" hint="Goes into the WhatsApp message with the total. It is never shown on the website.">
          {(id) => <textarea id={id} name="payDetails" rows={3} maxLength={600} defaultValue={settings.payDetails} placeholder="For example, your UPI ID or bank account" className={input} />}
        </Field>
        <Field label="Message after ordering" hint="Customers see this on their order page.">
          {(id) => <textarea id={id} name="paymentNote" rows={3} maxLength={600} defaultValue={settings.paymentNote} className={input} />}
        </Field>
        <Problem>{problem}</Problem>
        <button className={button.primary} disabled={busy}>
          {saved ? "Saved" : "Save"}
        </button>
      </form>
    </Panel>
  );
}

/** The date and time in India, the way a date field wants it. */
const forField = (utc: string) => (utc ? new Date(Date.parse(utc) + 330 * 60_000).toISOString().slice(0, 16) : "");

/** For repairs or a holiday: visitors get a friendly page, the team still sees the shop. */
function ClosePanel({ closed, onChanged }: { closed: Summary["closed"]; onChanged: () => void }) {
  const { busy, problem, run } = useAction();
  const [asking, setAsking] = useState(false);
  const put = (body: object) => run(async () => (await api("admin/closed", { method: "PUT", body }), setAsking(false), onChanged()));
  return (
    <Panel title="Close the shop for a while">
      {closed ? (
        <p className="rounded-lg bg-sun px-4 pt-3 pb-2.5 leading-snug font-semibold">
          The shop has been closed for visitors since {when(closed.since)}. {closed.opensAt ? `It opens by itself on ${when(closed.opensAt)}.` : "It stays closed until you open it."}
        </p>
      ) : (
        <p className="leading-snug text-ink-soft">For repairs, new photos or a holiday. Visitors see one page with your message, WhatsApp and Instagram. You still see the whole shop, and customers can still open their order.</p>
      )}
      {(closed || asking) && (
        <form
          className="mt-4 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void put({ closed: true, message: String(f.get("message")), opensAt: String(f.get("opensAt")) });
          }}
        >
          <Field label="What visitors read">{(id) => <textarea id={id} name="message" rows={3} maxLength={300} defaultValue={closed?.message ?? ""} placeholder="We're making some changes to the shop. Please come back soon." className={input} />}</Field>
          <Field label="Opens by itself on (optional)" hint="Leave it empty to open the shop yourself.">{(id) => <input id={id} name="opensAt" type="datetime-local" defaultValue={forField(closed?.opensAt ?? "")} className={input} />}</Field>
          <div className="flex flex-wrap gap-2">
            {closed ? (
              <>
                <button type="button" className={button.primary} disabled={busy} onClick={() => void put({ closed: false })}>Open the shop now</button>
                <button className={button.quiet} disabled={busy}>Save the changes</button>
              </>
            ) : (
              <>
                <button className={button.primary} disabled={busy}>Close the shop now</button>
                <button type="button" className={button.quiet} onClick={() => setAsking(false)}>Keep it open</button>
              </>
            )}
          </div>
        </form>
      )}
      {!closed && !asking && <button type="button" className={`${button.quiet} mt-4`} onClick={() => setAsking(true)}>Close the shop</button>}
      <div className="mt-4 empty:hidden"><Problem>{problem}</Problem></div>
    </Panel>
  );
}

function OwnSignIn() {
  const [mine, setMine] = useState<{ email: string; hasPassword: boolean } | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, problem, run } = useAction();
  useEffect(() => void api<{ email: string; hasPassword: boolean }>("admin/sign-in").then(setMine, () => {}), []);
  if (!mine) return null;
  return (
    <Panel title="Your sign-in">
      <form
        className="space-y-5"
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const body = Object.fromEntries(new FormData(form)) as { email: string; password: string };
          void run(async () => {
            await api("admin/sign-in", { method: "PUT", body });
            setMine({ email: body.email, hasPassword: mine.hasPassword || Boolean(body.password) });
            (form.elements.namedItem("password") as HTMLInputElement).value = "";
            setSaved(true);
          });
        }}
      >
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <Field label="Email" hint="“Forgot password” sends the link here.">{(id) => <input id={id} name="email" type="email" required autoComplete="username" defaultValue={mine.email} className={input} />}</Field>
          <Field label={mine.hasPassword ? "New password" : "Choose a password"} hint={mine.hasPassword ? "Leave empty to keep it. Changing it signs out your other devices." : "At least 10 characters."}>
            {(id) => <input id={id} name="password" type="password" minLength={10} required={!mine.hasPassword} autoComplete="new-password" className={input} />}
          </Field>
        </div>
        <Problem>{problem}</Problem>
        <button className={button.primary} disabled={busy}>{saved ? "Saved" : "Save"}</button>
      </form>
    </Panel>
  );
}

/** One tap sign-in for customers. Free, but Google wants the shop to register once. */
function GooglePanel() {
  const [clientId, setClientId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, problem, run } = useAction();
  useEffect(() => void api<{ googleClientId: string }>("admin/google").then((g) => setClientId(g.googleClientId), () => {}), []);
  if (clientId == null) return null;
  const link = "text-navy-800 underline underline-offset-4";
  return (
    <Panel title="“Continue with Google” for customers">
      <p className="text-ink-soft">{clientId ? "On. Customers can join with one tap." : "Optional and free. Without it, customers join with their mobile number and a PIN."}</p>
      <details className="mt-2" open={!clientId}>
        <summary className={`min-h-11 cursor-pointer content-center font-semibold ${link}`}>{clientId ? "Change" : "How to switch it on"}</summary>
        <ol className="mt-1 list-decimal space-y-2 pl-5 leading-snug">
          <li>
            Open <a className={link} href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener noreferrer">Google Cloud, Clients</a> with SAAJ&rsquo;s own Google account and create a project called SAAJ.
          </li>
          <li>Create a client of the type “Web application”.</li>
          <li>Under “Authorised JavaScript origins” add this shop&rsquo;s address.</li>
          <li>Open Audience and press “Publish app”, so every customer can use it, not only test users.</li>
          <li>Copy the Client ID and paste it here. The secret isn&rsquo;t needed.</li>
        </ol>
        <form
          className="mt-5 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const id = String(new FormData(e.currentTarget).get("clientId")).trim();
            void run(async () => {
              setClientId((await api<{ googleClientId: string }>("admin/google", { method: "PUT", body: { clientId: id } })).googleClientId);
              setSaved(true);
            });
          }}
        >
          <Field label="Client ID" hint="Ends with .apps.googleusercontent.com. Empty switches it off.">{(id) => <input id={id} name="clientId" defaultValue={clientId} autoComplete="off" onChange={() => setSaved(false)} className={input} />}</Field>
          <Problem>{problem}</Problem>
          <button className={button.primary} disabled={busy}>{saved ? "Saved" : "Save"}</button>
        </form>
      </details>
    </Panel>
  );
}

type Person = Staff & { email: string; lastSeen: string | null };

function StaffPanel({ me }: { me: Staff }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [fresh, setFresh] = useState<{ name: string; passcode: string; invited?: boolean } | null>(null);
  const { busy, problem, run } = useAction();
  const load = () => api<Person[]>("admin/staff").then(setPeople);
  useEffect(() => void api<Person[]>("admin/staff").then(setPeople, () => {}), []);

  return (
    <Panel title="Staff">
      <ul className="divide-y divide-sand-300">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 first:pt-0">
            <span className="min-w-0 font-semibold">
              {p.name}
              <span className="block text-[0.95rem] leading-snug font-normal break-words text-ink-soft">
                {p.role === "owner" ? "Owner" : "Staff"}
                {p.email && `, ${p.email}`}
                {p.lastSeen && `, last signed in ${when(p.lastSeen)}`}
              </span>
            </span>
            {p.id !== me.id && (
              <span className="flex flex-wrap items-center gap-1 [&_.btn-outline]:!px-4">
                <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => setFresh({ name: p.name, ...(await api<{ passcode: string }>(`admin/staff/${p.id}/passcode`, { body: {} })) }))}>
                  New passcode
                </button>
                <ConfirmButton label="Remove" ask={`Remove ${p.name}? They're signed out everywhere, and their chat stops working.`} yes="Remove" disabled={busy} onYes={() => void run(async () => (await api(`admin/staff/${p.id}`, { method: "DELETE" }), await load()))} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {fresh && (
        <div className="my-3 space-y-3 rounded-xl bg-sun p-4">
          <p className="leading-snug">
            {fresh.invited ? `We've emailed ${fresh.name} a link to choose a password. This is their spare passcode, shown only once.` : `Give this passcode to ${fresh.name}. It's shown only once.`}
          </p>
          <Passcode value={fresh.passcode} />
        </div>
      )}
      <form
        className="mt-1 space-y-5 border-t border-sand-300 pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const body = Object.fromEntries(new FormData(form));
          void run(async () => {
            setFresh(await api<{ name: string; passcode: string; invited: boolean }>("admin/staff", { body }));
            form.reset();
            await load();
          });
        }}
      >
        <h3 className="text-[1.2rem]">Add someone</h3>
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <Field label="Their name">{(id) => <input id={id} name="name" required maxLength={60} autoComplete="off" className={input} />}</Field>
          <Field label="Their email (optional)" hint="They get a link to choose a password.">{(id) => <input id={id} name="email" type="email" autoComplete="off" className={input} />}</Field>
        </div>
        <button className={button.quiet} disabled={busy}>
          Add to the team
        </button>
      </form>
      <div className="mt-4 empty:hidden"><Problem>{problem}</Problem></div>
    </Panel>
  );
}

const ChatPanel = ({ url }: { url: string }) => (
  <Panel title="Run the shop by chat">
    <p className="leading-snug text-ink-soft">Nearly everything in this dashboard can also be done by writing to Claude: orders, stock, photos, posters, vouchers and the home page. Claude asks before it changes anything, and changes are live straight away.</p>
    <ul className="mt-4 grid gap-1.5">
      {[
        "Add these sarees to stock, ₹2,400 each, one piece (add the photos in the box Claude opens)",
        "Make a poster for our stall 70 at Krantivira Maidan, Ponda, 9 to 12 January, and put it on top of the home page",
        "Sunita paid by UPI",
        "Make 20 vouchers of ₹200 for the Ponda stall, till the end of January",
        "How many people used the Ponda vouchers?",
        "Close the shop till 6 pm, we are taking new photos",
      ].map((x) => (
        <li key={x} className="rounded-lg bg-ivory-100 px-3.5 pt-2.5 pb-2 leading-snug">“{x}”</li>
      ))}
    </ul>
    <h3 className="mt-5 text-[1.15rem]">Set it up once</h3>
    <ol className="mt-2 list-decimal space-y-2 pl-5 leading-snug">
      <li>On a computer, open claude.ai and go to Customize, Connectors.</li>
      <li>Press “+ Add”, then “Add custom connector”, and paste this address.</li>
      <li>Sign in with your own SAAJ email and password, and press Allow. After that it also works in the Claude phone app.</li>
    </ol>
    <p className="my-4 rounded-lg border-[1.5px] border-sand-300 px-3.5 pt-3 pb-2.5 font-semibold break-all select-all">{url}</p>
    <CopyButton text={url} label="Copy address" />
    <p className="mt-3 text-[0.95rem] leading-snug text-ink-soft">Whoever connects can see customers&rsquo; addresses, so only your team should. Remove someone under Staff and their chat stops working too. The same address works in Gemini, where Google allows custom apps.</p>
  </Panel>
);
