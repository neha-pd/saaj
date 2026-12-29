"use client";

import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { InstagramPanel } from "./InstagramPanel";
import { Passcode } from "./SignIn";
import type { Settings, Staff } from "./types";
import { ConfirmButton, CopyButton, Field, Panel, Problem, button, downloadCsv, input, useAction, when } from "./ui";

export function SettingsView({ staff, onSignedOut }: { staff: Staff; onSignedOut: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isOwner = staff.role === "owner";
  useEffect(() => void api<Settings>("admin/settings").then(setSettings, (e) => setProblem(messageOf(e))), []);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl">Settings</h1>
      <Problem>{problem}</Problem>
      {settings && isOwner && <ShopSettings settings={settings} onSaved={(s) => setSettings({ ...settings, ...s })} />}
      <InstagramPanel isOwner={isOwner} />
      {isOwner && <StaffPanel me={staff} />}
      {settings && <GeminiPanel url={settings.geminiUrl} />}
      <Newsletter />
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

type Person = Staff & { lastSeen: string | null };

function StaffPanel({ me }: { me: Staff }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [fresh, setFresh] = useState<{ name: string; passcode: string } | null>(null);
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
            Give this passcode to {fresh.name}. It&rsquo;s shown only once.
          </p>
          <Passcode value={fresh.passcode} />
        </div>
      )}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const name = String(new FormData(form).get("name"));
          void run(async () => {
            setFresh(await api<{ name: string; passcode: string }>("admin/staff", { body: { name } }));
            form.reset();
            await load();
          });
        }}
      >
        <div className="flex-1">
          <Field label="Add someone">{(id) => <input id={id} name="name" required maxLength={60} placeholder="Their name" className={input} />}</Field>
        </div>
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
    <p className="text-ink-soft">Then you can type things like “set stock of SK-102 to 3” or “show orders to ship”. Gemini asks before it changes anything.</p>
    <ol className="mt-3 list-decimal space-y-1.5 pl-5">
      <li>On a computer, open gemini.google.com and go to its connectors or connected apps.</li>
      <li>Add a custom app and paste this address.</li>
      <li>Sign in with your own SAAJ passcode. After that it also works in the Gemini phone app.</li>
    </ol>
    <p className="my-3 border border-sand-300 bg-ivory-100 px-3 py-3 break-all select-all">{url}</p>
    <CopyButton text={url} label="Copy address" />
    <p className="mt-3 text-sm text-ink-soft">Google says custom apps are for people in the US for now, so this may not appear in every account.</p>
  </Panel>
);

function Newsletter() {
  const [list, setList] = useState<{ email: string; createdAt: string }[] | null>(null);
  useEffect(() => void api<{ email: string; createdAt: string }[]>("admin/subscribers").then(setList, () => setList([])), []);
  if (!list) return null;
  return (
    <Panel title="Newsletter sign-ups">
      <p className="text-ink-soft">{list.length ? `${list.length} ${list.length === 1 ? "person has" : "people have"} signed up. SAAJ doesn't send emails by itself yet.` : "Nobody has signed up yet."}</p>
      {list.length > 0 && (
        <button type="button" className={`${button.quiet} mt-3`} onClick={() => downloadCsv("saaj-newsletter.csv", [["Email", "Joined"], ...list.map((s) => [s.email, when(s.createdAt)])])}>
          Download the list
        </button>
      )}
    </Panel>
  );
}
