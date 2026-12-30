"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/shop-api";
import { ConfirmButton, Field, Panel, Problem, button, input, useAction } from "./ui";

type Status = { connected: boolean; to: string[]; from: string; error: string };

/** The email the team gets for every website order. Sent through Resend. */
export function AlertsPanel({ isOwner }: { isOwner: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [editing, setEditing] = useState(false);
  const [sent, setSent] = useState(false);
  const { busy, problem, run } = useAction();
  useEffect(() => void api<Status>("admin/alerts").then(setStatus, () => {}), []);
  if (!status) return null;
  const form = isOwner && (editing || !status.connected);

  return (
    <Panel title="Email for every new order">
      {status.connected && !editing && (
        <>
          <p>
            New orders are emailed to <strong className="font-bold break-words">{status.to.join(", ")}</strong>.
          </p>
          {sent && <p className="mt-2 font-semibold text-[#17603c]" role="status">Test email sent. Check the inbox, and Spam the first time.</p>}
          {status.error && <div className="mt-3"><Problem>{status.error}</Problem></div>}
          {isOwner && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className={button.quiet} onClick={() => (setEditing(true), setSent(false))}>
                Change
              </button>
              <ConfirmButton label="Turn off" ask="Stop emailing new orders? They still appear in the dashboard." yes="Turn off" disabled={busy} onYes={() => void run(async () => setStatus(await api<Status>("admin/alerts", { method: "DELETE" })))} />
            </div>
          )}
        </>
      )}
      {!isOwner && !status.connected && <p className="text-ink-soft">Not set up yet. The owner can do it here.</p>}
      {form && (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const key = String(f.get("key")).trim();
            void run(async () => {
              setStatus(await api<Status>("admin/alerts", { method: "PUT", body: { ...(key && { key }), to: String(f.get("to")).split(/[\s,;]+/).filter(Boolean), from: String(f.get("from")).trim() } }));
              setEditing(false);
              setSent(true);
            });
          }}
        >
          {!status.connected && (
            <ol className="list-decimal space-y-2 pl-5 leading-snug">
              <li>
                Open{" "}
                <a className="text-navy-800 underline underline-offset-4" href="https://resend.com/signup" target="_blank" rel="noopener noreferrer">
                  resend.com
                </a>{" "}
                and sign up free with the email that should get the orders.
              </li>
              <li>There, open API Keys, create a key and copy it.</li>
              <li>Paste it here. We send a test email straight away.</li>
            </ol>
          )}
          <Field label="Resend key" hint={status.connected ? "Leave empty to keep the one you have." : "Starts with re_. It is kept on the server and never shown again."}>
            {(id) => <input id={id} name="key" type="password" autoComplete="off" required={!status.connected} className={input} />}
          </Field>
          <Field label="Send orders to" hint="Without your own domain, use the same email you signed up to Resend with.">
            {(id) => <input id={id} name="to" type="text" inputMode="email" required defaultValue={status.to.join(", ")} placeholder="saaj@gmail.com" className={input} />}
          </Field>
          <Field label="Sender (optional)" hint="Only after you add your own domain in Resend. Then you can also send to the whole team.">
            {(id) => <input id={id} name="from" defaultValue={status.from} placeholder="SAAJ <orders@yourdomain.com>" className={input} />}
          </Field>
          <Problem>{problem}</Problem>
          <div className="flex flex-wrap gap-2">
            <button className={button.primary} disabled={busy}>
              {busy ? "Sending a test…" : "Save and send a test"}
            </button>
            {status.connected && (
              <button type="button" className={button.quiet} onClick={() => setEditing(false)}>
                Don&rsquo;t change
              </button>
            )}
          </div>
        </form>
      )}
      {!form && <div className="mt-4 empty:hidden"><Problem>{problem}</Problem></div>}
    </Panel>
  );
}
