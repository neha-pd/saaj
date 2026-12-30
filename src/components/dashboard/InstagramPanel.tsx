"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api } from "@/lib/shop-api";
import { ConfirmButton, Field, Panel, Problem, button, input, useAction, when } from "./ui";

type Reel = { id: string; code: string; title: string; tags: string[]; poster: string; hidden: boolean; plays: boolean; uploaded: boolean; postedAt: string };
type Status = { connected: boolean; username: string; error: string; syncedAt: string; groups: { tag: string; label: string }[]; reels: Reel[] };

/** Connect Instagram once; choose which hashtags bring a reel to the website. */
export function InstagramPanel({ isOwner }: { isOwner: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const { busy, problem, run } = useAction();
  useEffect(() => void api<Status>("admin/instagram").then(setStatus, () => {}), []);
  if (!status) return null;

  return (
    <Panel title="Reels from Instagram">
      {status.connected ? (
        <>
          <p>
            Connected to <strong className="font-medium">@{status.username}</strong>.{status.syncedAt && ` Last checked ${when(status.syncedAt)}.`} New reels are looked for every hour.
          </p>
          {status.error && <div className="mt-3"><Problem>{status.error}</Problem></div>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => setStatus(await api<Status>("admin/instagram", { method: "POST" })))}>
              {busy ? "Checking…" : "Check now"}
            </button>
            {isOwner && <ConfirmButton label="Disconnect" ask="Disconnect Instagram? Its reels leave the website." yes="Disconnect" disabled={busy} onYes={() => void run(async () => setStatus(await api<Status>("admin/instagram", { method: "DELETE" })))} />}
          </div>
        </>
      ) : isOwner ? (
        <Connect busy={busy} onConnect={(token) => run(async () => setStatus(await api<Status>("admin/instagram", { method: "PUT", body: { token } })))} />
      ) : (
        <p className="text-ink-soft">Not connected yet. The owner can connect it here.</p>
      )}
      <div className="mt-3 empty:hidden"><Problem>{problem}</Problem></div>

      <Tags key={JSON.stringify(status.groups)} groups={status.groups} onSaved={setStatus} />

      {status.reels.length > 0 && (
        <ul className="mt-5 divide-y divide-sand-300/70 border-t border-sand-300/70">
          {status.reels.map((r) => (
            <ReelRow key={r.id} reel={r} groups={status.groups} onChange={setStatus} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Connect({ busy, onConnect }: { busy: boolean; onConnect: (token: string) => void }) {
  return (
    <>
      <p className="text-ink-soft">Connect once, and new reels come to the website by themselves.</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5">
        <li>
          On a computer, open{" "}
          <a className="text-navy-800 underline underline-offset-4" href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">
            developers.facebook.com/apps
          </a>{" "}
          and create a free app. Pick the use case “Manage messaging &amp; content on Instagram”, and choose SAAJ&rsquo;s business portfolio (free, Meta offers to make one).
        </li>
        <li>Open Use cases, then Customize, then “API setup with Unified login”.</li>
        <li>Press “Create new configuration”. If it asks how long the token lasts, choose never. Then “Use this configuration”.</li>
        <li>Under “Generate access tokens”, press “Add account” and enter SAAJ&rsquo;s Instagram name.</li>
        <li>On instagram.com, signed in as SAAJ, accept it: Settings, Website permissions, Apps and websites, Tester invites.</li>
        <li>Back in the app, press “Generate token”, sign in, choose SAAJ, and copy the token. It is shown only once. Paste it here.</li>
      </ol>
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onConnect(String(new FormData(e.currentTarget).get("token")));
        }}
      >
        <Field label="Instagram token" hint="Works like a password. It is kept on the server and never shown again.">
          {(id) => <input id={id} name="token" type="password" required autoComplete="off" className={input} />}
        </Field>
        <button className={button.primary} disabled={busy}>
          {busy ? "Connecting…" : "Connect Instagram"}
        </button>
      </form>
    </>
  );
}

function Tags({ groups, onSaved }: { groups: Status["groups"]; onSaved: (s: Status) => void }) {
  const [rows, setRows] = useState(groups);
  const { busy, problem, run } = useAction();
  const changed = JSON.stringify(rows) !== JSON.stringify(groups);
  const set = (i: number, change: Partial<Status["groups"][number]>) => setRows((all) => all.map((r, n) => (n === i ? { ...r, ...change } : r)));
  return (
    <form
      className="mt-5 border-t border-sand-300/70 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => onSaved(await api<Status>("admin/instagram", { method: "PATCH", body: { groups: rows } })));
      }}
    >
      <p className="font-medium">Hashtags that show a reel on the website</p>
      <p className="mt-1 text-sm text-ink-soft">A reel appears only if its caption has one of these. The names become the buttons above the reels, in this order.</p>
      <div className="mt-3 space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <input aria-label={`Hashtag ${i + 1}`} value={`#${r.tag}`} onChange={(e) => set(i, { tag: e.target.value.replace(/[#\s]/g, "").toLowerCase() })} className={input} />
            <input aria-label={`Name for hashtag ${i + 1}`} value={r.label} maxLength={30} onChange={(e) => set(i, { label: e.target.value })} className={input} />
            <button type="button" className={button.danger} onClick={() => setRows((all) => all.filter((_, n) => n !== i))} aria-label={`Remove #${r.tag}`}>
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {rows.length < 8 && (
          <button type="button" className={button.quiet} onClick={() => setRows((all) => [...all, { tag: "", label: "" }])}>
            Add a hashtag
          </button>
        )}
        {changed && (
          <button className={button.primary} disabled={busy}>
            Save hashtags
          </button>
        )}
      </div>
      <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
    </form>
  );
}

function ReelRow({ reel: r, groups, onChange }: { reel: Reel; groups: Status["groups"]; onChange: (s: Status) => void }) {
  const { busy, problem, run } = useAction();
  const names = groups.filter((g) => r.tags.includes(g.tag)).map((g) => g.label);
  return (
    <li className="py-3">
      <div className="flex gap-3">
        <span className="relative h-20 w-12 shrink-0 overflow-hidden rounded-lg bg-ivory-200">
          <Image src={r.poster} alt="" fill sizes="48px" className="object-cover" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate">{r.title}</p>
          <p className="text-sm text-ink-soft">
            {names.length ? (r.hidden ? "Hidden by staff" : `On the website: ${names.join(", ")}`) : "Not on the website: no matching hashtag"} · {when(r.postedAt)}
          </p>
          <p className="text-sm text-ink-soft">{r.uploaded ? "Plays your uploaded video, without sound" : r.plays ? "Plays by itself" : "Shows its cover: Instagram keeps back videos with its songs"}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {names.length > 0 && (
              <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => onChange(await api<Status>(`admin/reels/${r.id}`, { method: "PATCH", body: { hidden: !r.hidden } })))}>
                {r.hidden ? "Show" : "Hide"}
              </button>
            )}
            {(!r.plays || r.uploaded) && (
              <label className={`${button.quiet} cursor-pointer focus-within:outline-2 focus-within:outline-rose-600 ${busy ? "pointer-events-none opacity-60" : ""}`}>
                {busy ? "Uploading…" : r.uploaded ? "Replace video" : "Upload its video"}
                <input
                  type="file"
                  accept="video/mp4,video/quicktime"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    const form = new FormData();
                    form.set("video", file);
                    void run(async () => {
                      if (file.size > 24_000_000) throw new Error("That video is over 24 MB. Make it shorter or smaller.");
                      onChange(await api<Status>(`admin/reels/${r.id}/video`, { form }));
                    });
                  }}
                />
              </label>
            )}
          </div>
          <div className="mt-2 empty:hidden"><Problem>{problem}</Problem></div>
        </div>
      </div>
    </li>
  );
}
