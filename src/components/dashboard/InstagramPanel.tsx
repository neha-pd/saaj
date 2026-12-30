"use client";

import Image from "next/image";
import { memo, useEffect, useState } from "react";
import { PlayIcon } from "@/components/ui/Icons";
import { api, messageOf } from "@/lib/shop-api";
import { SareeSelect, type AdminReel, type FullSaree, type InstagramStatus } from "./content-bits";
import { ConfirmButton, Field, Panel, Problem, button, choice, input, textButton, useAction, when } from "./ui";

/** So many reels at a time. SAAJ's newest 60 are kept. */
const PAGE = 24;
const isOn = (r: AdminReel) => !r.hidden && (r.tags.length > 0 || Boolean(r.saree));

/** Which reels the website shows, where, and which saree each one sells. Connecting Instagram is here too. */
export function InstagramPanel({ isOwner }: { isOwner: boolean }) {
  const [status, setStatus] = useState<InstagramStatus | null>(null);
  const [sarees, setSarees] = useState<FullSaree[]>([]);
  const [show, setShow] = useState("all");
  const [most, setMost] = useState(PAGE);
  const [failed, setFailed] = useState<string | null>(null);
  const { busy, problem, run } = useAction();
  useEffect(() => {
    void api<InstagramStatus>("admin/instagram").then(setStatus, (e) => setFailed(messageOf(e)));
    void api<FullSaree[]>("admin/sarees").then(setSarees, () => {});
  }, []);
  if (!status) return failed ? <Problem>{failed}</Problem> : <p className="py-10 text-center text-ink-soft" role="status">Opening the reels…</p>;

  const filters: { id: string; name: string; test: (r: AdminReel) => boolean }[] = [
    { id: "all", name: "All", test: () => true },
    { id: "saree", name: "Selling a saree", test: (r) => Boolean(r.saree) && !r.hidden },
    ...status.groups.map((g) => ({ id: g.tag, name: g.label, test: (r: AdminReel) => r.tags.includes(g.tag) && !r.hidden })),
    { id: "off", name: "Not on the website", test: (r) => !isOn(r) },
  ];
  const now = filters.find((f) => f.id === show) ?? filters[0];
  const list = status.reels.filter(now.test);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {!status.connected && (
        <Panel title="Connect Instagram">
          {isOwner ? (
            <Connect busy={busy} onConnect={(token) => run(async () => setStatus(await api<InstagramStatus>("admin/instagram", { method: "PUT", body: { token } })))} />
          ) : (
            <p className="text-ink-soft">Not connected yet. The owner can connect it here.</p>
          )}
          <div className="mt-3 empty:hidden"><Problem>{problem}</Problem></div>
        </Panel>
      )}

      {status.reels.length > 0 && (
        <>
          <p className="max-w-3xl text-lg">Choose where each reel plays, and which saree it shows. Then customers can add that saree to their bag from the reel. It is saved at once.</p>
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button key={f.id} type="button" aria-pressed={now.id === f.id} className={choice(now.id === f.id)} onClick={() => (setShow(f.id), setMost(PAGE))}>
                {f.name}
                <span className="ml-2 font-normal">{status.reels.filter(f.test).length}</span>
              </button>
            ))}
          </div>
          {list.length === 0 && <p className="rounded-xl bg-white px-5 py-8 text-center text-ink-soft">No reels here.</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
            {list.slice(0, most).map((r) => (
              <ReelCard key={r.id} reel={r} groups={status.groups} sarees={sarees} onChange={setStatus} />
            ))}
          </ul>
          {list.length > most && (
            <button type="button" className={`${button.quiet} justify-self-start`} onClick={() => setMost((n) => n + PAGE)}>
              Show more ({list.length - most} left)
            </button>
          )}
        </>
      )}

      <Panel title="How reels come to the website">
        {status.connected && (
          <>
            <p>
              Connected to <b>@{status.username}</b>.{status.syncedAt && ` Last checked ${when(status.syncedAt)}.`} New reels are looked for every hour.
            </p>
            {status.error && <div className="mt-3"><Problem>{status.error}</Problem></div>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={button.quiet} disabled={busy} onClick={() => void run(async () => setStatus(await api<InstagramStatus>("admin/instagram", { method: "POST" })))}>
                {busy ? "Checking…" : "Check now"}
              </button>
              {isOwner && <ConfirmButton label="Disconnect" ask="Disconnect Instagram? Its reels leave the website." yes="Disconnect" disabled={busy} onYes={() => void run(async () => setStatus(await api<InstagramStatus>("admin/instagram", { method: "DELETE" })))} />}
            </div>
            <div className="mt-3 empty:hidden"><Problem>{problem}</Problem></div>
          </>
        )}
        <Tags key={JSON.stringify([status.groups, status.byWords])} groups={status.groups} byWords={status.byWords} onSaved={setStatus} />
      </Panel>
    </div>
  );
}

const ReelCard = memo(function ReelCard({ reel: r, groups, sarees, onChange }: { reel: AdminReel; groups: InstagramStatus["groups"]; sarees: FullSaree[]; onChange: (s: InstagramStatus) => void }) {
  const { busy, problem, run } = useAction();
  const save = (body: { hidden?: boolean; placed?: string; saree?: string }) => void run(async () => onChange(await api<InstagramStatus>(`admin/reels/${r.id}`, { method: "PATCH", body })));
  const guess = groups.find((g) => r.tags.includes(g.tag));
  return (
    <li className="overflow-hidden rounded-xl bg-white [contain-intrinsic-size:auto_30rem] [content-visibility:auto]">
      <a href={`https://www.instagram.com/reel/${r.code}/`} target="_blank" rel="noopener noreferrer" aria-label={`Watch on Instagram: ${r.title}`} className="relative block aspect-[5/4] overflow-hidden bg-ivory-200">
        <Image src={r.poster} alt="" fill sizes="280px" unoptimized className={`object-cover object-[50%_30%] ${isOn(r) ? "" : "opacity-50 grayscale"}`} />
        <span aria-hidden className="absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full bg-white"><PlayIcon size={20} /></span>
      </a>
      <div className="grid gap-3.5 p-4">
        <div>
          <p className="line-clamp-2 leading-snug font-semibold">{r.title}</p>
          <p className="text-[0.95rem] text-ink-soft">
            {when(r.postedAt)}. {r.uploaded ? "Plays your own video, without sound." : r.plays ? "Plays by itself." : "Shows its cover: Instagram keeps back videos with its songs."}{r.past ? " Comes last, because it is over." : ""}
          </p>
        </div>
        <Field label="Where it plays">
          {(id) => (
            <select id={id} className={input} disabled={busy} value={r.hidden ? "hide" : r.placed} onChange={(e) => save(e.target.value === "hide" ? { hidden: true } : { hidden: false, placed: e.target.value })}>
              <option value="">By itself{r.placed ? "" : `: ${guess ? guess.label : "nowhere"}`}</option>
              {groups.map((g) => <option key={g.tag} value={g.tag}>{g.label}</option>)}
              <option value="hide">Not on the website</option>
            </select>
          )}
        </Field>
        <Field label="Saree it shows">{(id) => <SareeSelect id={id} value={r.saree ?? ""} none="No saree" sarees={sarees} disabled={busy || r.hidden} onPick={(saree) => save({ saree })} />}</Field>
        {(!r.plays || r.uploaded) && (
          <label className={`${textButton} cursor-pointer focus-within:outline-2 focus-within:outline-rose-600 ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy ? "Saving…" : r.uploaded ? "Replace its video" : "Upload its video"}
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
                  onChange(await api<InstagramStatus>(`admin/reels/${r.id}/video`, { form }));
                });
              }}
            />
          </label>
        )}
        <Problem>{problem}</Problem>
      </div>
    </li>
  );
});

function Connect({ busy, onConnect }: { busy: boolean; onConnect: (token: string) => void }) {
  return (
    <>
      <p className="text-ink-soft">Connect once, and new reels come to the website by themselves.</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5">
        <li>
          On a computer, open{" "}
          <a className="font-semibold underline underline-offset-4" href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">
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
        className="mt-4 grid max-w-xl gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          onConnect(String(new FormData(e.currentTarget).get("token")));
        }}
      >
        <Field label="Instagram token" hint="Works like a password. It is kept on the server and never shown again.">
          {(id) => <input id={id} name="token" type="password" required autoComplete="off" className={input} />}
        </Field>
        <button className={`${button.primary} justify-self-start`} disabled={busy}>
          {busy ? "Connecting…" : "Connect Instagram"}
        </button>
      </form>
    </>
  );
}

function Tags({ groups, byWords, onSaved }: { groups: InstagramStatus["groups"]; byWords: boolean; onSaved: (s: InstagramStatus) => void }) {
  const [rows, setRows] = useState(groups);
  const { busy, problem, run } = useAction();
  const [words, setWords] = useState(byWords);
  const changed = JSON.stringify(rows) !== JSON.stringify(groups) || words !== byWords;
  const set = (i: number, change: Partial<InstagramStatus["groups"][number]>) => setRows((all) => all.map((r, n) => (n === i ? { ...r, ...change } : r)));
  return (
    <form
      className="mt-5 grid gap-4 border-t border-sand-300 pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => onSaved(await api<InstagramStatus>("admin/instagram", { method: "PATCH", body: { groups: rows, byWords: words } })));
      }}
    >
      <div>
        <h3 className="text-lg">Hashtags that sort reels</h3>
        <p className="mt-1 text-ink-soft">A reel with one of these hashtags always shows, in that group.</p>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2.5">
          <Field label="Hashtag">{(id) => <input id={id} value={`#${r.tag}`} autoComplete="off" onChange={(e) => set(i, { tag: e.target.value.replace(/[#\s]/g, "").toLowerCase() })} className={input} />}</Field>
          <Field label="Name">{(id) => <input id={id} value={r.label} maxLength={30} autoComplete="off" onChange={(e) => set(i, { label: e.target.value })} className={input} />}</Field>
          <button type="button" className={`${button.danger} !min-h-13 !px-2 sm:!px-4`} onClick={() => setRows((all) => all.filter((_, n) => n !== i))} aria-label={`Remove #${r.tag}`}>
            Remove
          </button>
        </div>
      ))}
      <label className="flex cursor-pointer gap-3 rounded-lg border-[1.5px] border-navy-800/35 p-4">
        <input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-navy-800" />
        <span className="font-semibold">
          Sort the other reels by their caption
          <span className="mt-0.5 block font-normal text-ink-soft">“Happy customer” goes under #review, “Stall no 24” under #exhibition, a saree under #newarrival. Stalls leave the site after 16 days and old offers after 30.</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        {rows.length < 8 && (
          <button type="button" className={button.quiet} onClick={() => setRows((all) => [...all, { tag: "", label: "" }])}>
            Add a hashtag
          </button>
        )}
        {changed && (
          <button className={button.primary} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        )}
      </div>
      <Problem>{problem}</Problem>
    </form>
  );
}
