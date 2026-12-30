"use client";

import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { AlertsPanel } from "./AlertsPanel";
import { Passcode } from "./SignIn";
import type { Settings, Staff } from "./types";
import { ConfirmButton, CopyButton, Field, Panel, Problem, button, input, useAction, when } from "./ui";

export function SettingsView({ staff, onSignedOut }: { staff: Staff; onSignedOut: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isOwner = staff.role === "owner";
  useEffect(() => void api<Settings>("admin/settings").then(setSettings, (e) => setProblem(messageOf(e))), []);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl">Settings</h1>
      <Problem>{problem}</Problem>
      <OwnSignIn />
      {settings && isOwner && <ShopSettings settings={settings} onSaved={(s) => setSettings({ ...settings, ...s })} />}
      <AlertsPanel isOwner={isOwner} />
      {isOwner && <StaffPanel me={staff} />}
      {isOwner && <GooglePanel />}
      {settings && <GeminiPanel url={settings.geminiUrl} />}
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
    </div>
  );
}

function ShopSettings({ settings, onSaved }: { settings: Settings; onSaved: (s: Partial<Settings>) => void }) {
  const { busy, problem, run } = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <Panel title="Taking orders and payment">
      <form
        className="space-y-4"
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(async () => {
            onSaved(await api<Settings>("admin/settings", { method: "PATCH", body: { ordersOpen: f.get("ordersOpen") === "on", paymentNote: f.get("paymentNote"), payDetails: f.get("payDetails") } }));
            setSaved(true);
          });
        }}
      >
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" name="ordersOpen" defaultChecked={settings.ordersOpen} className="size-5 accent-navy-800" />
          Take orders on the website
        </label>
        <Field label="Message after ordering" hint="Customers see this on their order page.">
          {(id) => <textarea id={id} name="paymentNote" rows={3} maxLength={600} defaultValue={settings.paymentNote} className={input} />}
        </Field>
        <Field label="How to pay" hint="Added to the WhatsApp message you send with the total. It isn't shown on the website.">
          {(id) => <textarea id={id} name="payDetails" rows={3} maxLength={600} defaultValue={settings.payDetails} placeholder="For example, your UPI ID or bank account" className={input} />}
        </Field>
        <Problem>{problem}</Problem>
        <button className={button.primary} disabled={busy}>
          {saved ? "Saved" : "Save"}
        </button>
      </form>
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
        className="space-y-3"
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
        <div className="grid gap-3 sm:grid-cols-2">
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
        <summary className={`min-h-11 cursor-pointer content-center ${link}`}>{clientId ? "Change" : "How to switch it on"}</summary>
        <ol className="mt-1 list-decimal space-y-1.5 pl-5">
          <li>
            Open <a className={link} href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener noreferrer">Google Cloud, Clients</a> with SAAJ&rsquo;s own Google account and create a project called SAAJ.
          </li>
          <li>Create a client of the type “Web application”.</li>
          <li>Under “Authorised JavaScript origins” add this shop&rsquo;s address.</li>
          <li>Open Audience and press “Publish app”, so every customer can use it, not only test users.</li>
          <li>Copy the Client ID and paste it here. The secret isn&rsquo;t needed.</li>
        </ol>
        <form
          className="mt-3 space-y-3"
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
      <ul className="divide-y divide-sand-300/70">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0">
            <span>
              {p.name}
              <span className="block text-sm text-ink-soft">
                {p.role === "owner" ? "Owner" : "Staff"}
                {p.email && ` · ${p.email}`}
                {p.lastSeen && ` · last signed in ${when(p.lastSeen)}`}
              </span>
            </span>
            {p.id !== me.id && (
              <span className="flex flex-wrap gap-1">
                <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => setFresh({ name: p.name, ...(await api<{ passcode: string }>(`admin/staff/${p.id}/passcode`, { body: {} })) }))}>
                  New passcode
                </button>
                <ConfirmButton label="Remove" ask={`Remove ${p.name}? They're signed out everywhere, including Gemini.`} yes="Remove" disabled={busy} onYes={() => void run(async () => (await api(`admin/staff/${p.id}`, { method: "DELETE" }), await load()))} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {fresh && (
        <div className="my-3 space-y-2 border-y border-sand-300/70 py-4">
          <p>
            {fresh.invited ? `We've emailed ${fresh.name} a link to choose a password. This is their spare passcode, shown only once.` : `Give this passcode to ${fresh.name}. It's shown only once.`}
          </p>
          <Passcode value={fresh.passcode} />
        </div>
      )}
      <form
        className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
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
        <Field label="Add someone">{(id) => <input id={id} name="name" required maxLength={60} placeholder="Their name" className={input} />}</Field>
        <Field label="Their email (optional)">{(id) => <input id={id} name="email" type="email" className={input} />}</Field>
        <button className={button.quiet} disabled={busy}>
          Add
        </button>
      </form>
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
    </Panel>
  );
}

const GeminiPanel = ({ url }: { url: string }) => (
  <Panel title="Run the shop from Gemini">
    <p className="text-ink-soft">Orders, sarees, slides, exhibitions, posters, offers, customers and messages: everything in this dashboard can also be done by chat. Gemini asks before it changes anything, and changes are live straight away.</p>
    <ul className="mt-3 space-y-1.5">
      {["Who still has to pay?", "Sunita paid by UPI", "Send Sunita's order, tracking EG123456789IN", "Set the stock of SK-102 to 3", "Add our stall 70 at Krantivira Maidan, Ponda, 9 to 12 January, and make the poster", "Make a 10% offer for second orders, till Sunday"].map((x) => (
        <li key={x} className="rounded-xl bg-ivory-100 px-3 py-2">“{x}”</li>
      ))}
    </ul>
    <ol className="mt-3 list-decimal space-y-1.5 pl-5">
      <li>On a computer, open gemini.google.com and go to its connectors or connected apps.</li>
      <li>Add a custom app and paste this address.</li>
      <li>Sign in with your own SAAJ email and password. After that it also works in the Gemini phone app.</li>
    </ol>
    <p className="my-3 rounded-xl border border-sand-300 bg-ivory-100 px-3 py-3 break-all select-all">{url}</p>
    <CopyButton text={url} label="Copy address" />
    <p className="mt-3 text-sm text-ink-soft">Google says custom apps are for people in the US for now, so this may not appear in every account.</p>
  </Panel>
);
