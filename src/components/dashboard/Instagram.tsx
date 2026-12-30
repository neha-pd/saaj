"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { InstagramIcon } from "@/components/ui/Icons";
import { api, messageOf } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { go } from "./Dashboard";
import { InstagramPanel } from "./InstagramPanel";
import type { Saree } from "./types";
import { Problem, button, choice, input, inr, useAction, when } from "./ui";

export type Chat = { id: string; name: string; at: string; last: string; waiting: boolean };
/** The last list, kept only in this open page, so coming back to it doesn't wait for Instagram again. */
type List = { chats: Chat[]; waiting: number; older: boolean };
let latest: List | null = null;
let asking: Promise<List> | null = null;
let more = false;
/** One question to Instagram at a time, however many parts of the page want the answer. */
export const loadChats = () =>
  (asking ??= api<List>(`admin/chats${more ? "?more=1" : ""}`)
    .then((r) => (latest = r))
    .finally(() => (asking = null)));

type Message = { id: string; mine: boolean; at: string; text: string; files: { kind: string; url: string }[]; link?: string; about?: string; unsupported?: boolean };
type Open = { id: string; name: string; messages: Message[]; open: boolean; until: string };

/** SAAJ's Instagram without leaving the dashboard: answer messages, and choose which reels the website shows. */
export function Instagram({ isOwner, onWaiting }: { isOwner: boolean; onWaiting: (n: number) => void }) {
  const params = useSearchParams();
  const reels = params.get("view") === "reels";
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl">Instagram</h1>
        <div role="group" aria-label="Instagram" className="flex gap-2">
          <button type="button" aria-pressed={!reels} className={choice(!reels)} onClick={() => go({ view: null }, true)}>Messages</button>
          <button type="button" aria-pressed={reels} className={choice(reels)} onClick={() => go({ view: "reels", chat: null }, true)}>Reels on the website</button>
        </div>
      </div>
      {reels ? <InstagramPanel isOwner={isOwner} /> : <Inbox onWaiting={onWaiting} chosen={params.get("chat")} />}
    </div>
  );
}

function Inbox({ chosen, onWaiting }: { chosen: string | null; onWaiting: (n: number) => void }) {
  const [list, setList] = useState<List | null>(() => latest);
  const [longer, setLonger] = useState(false);
  const chats = list?.chats;
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(
    () =>
      loadChats().then(
        (r) => (setList(r), setProblem(null), onWaiting(r.waiting)),
        (e) => setProblem(messageOf(e)),
      ),
    [onWaiting],
  );
  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 45_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <>
      <Problem>{problem}</Problem>
      {!chats && !problem && <p className="py-10 text-center text-ink-soft" role="status">Opening the messages. The first time takes a few seconds…</p>}
      {chats && (
        <div className="grid items-start gap-4 lg:grid-cols-[21rem_1fr]">
          <ul className={`divide-y divide-sand-300/70 overflow-hidden rounded-2xl border border-sand-300 bg-white ${chosen ? "max-lg:hidden" : ""}`}>
            {chats.length === 0 && <li className="p-5 text-ink-soft">No messages yet.</li>}
            {chats.map((c) => (
              <li key={c.id}>
                <button type="button" aria-current={c.id === chosen ? "true" : undefined} onClick={() => go({ chat: c.id })} className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-ivory-100 ${c.id === chosen ? "bg-navy-100" : ""}`}>
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-rose-50 font-medium text-rose-600 uppercase">{c.name[0]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate ${c.waiting ? "font-medium text-navy-800" : ""}`}>{c.name}</span>
                      <span className="shrink-0 text-sm text-ink-soft">{c.at && when(c.at)}</span>
                    </span>
                    <span className={`block truncate text-[0.95rem] ${c.waiting ? "text-ink" : "text-ink-soft"}`}>{c.last}</span>
                    {c.waiting && <span className="mt-1 inline-block rounded-full bg-rose-600 px-2.5 text-sm leading-6 text-white">Waiting for an answer</span>}
                  </span>
                </button>
              </li>
            ))}
            {list?.older && (
              <li className="p-3">
                <button type="button" className={`${button.quiet} w-full`} disabled={longer} onClick={() => {
                  more = true;
                  setLonger(true);
                  void load().finally(() => setLonger(false));
                }}>
                  {longer ? "Getting older ones…" : "Show older"}
                </button>
              </li>
            )}
          </ul>
          {chosen ? <Thread key={chosen} id={chosen} onSent={load} /> : <p className="hidden rounded-2xl border border-dashed border-sand-300 p-10 text-center text-ink-soft lg:block">Choose a conversation.</p>}
        </div>
      )}
      <p className="text-sm text-ink-soft">Messages are read from Instagram and never saved in the shop. Posting, stories and comments stay in the Instagram app.</p>
    </>
  );
}

/** Answers used every day. They land in the box, so the team can change them before sending. */
const READY = [
  { label: "How to order", text: `You can order on our website: ${site.url}. Choose your saree and fill in your address. We'll message you on WhatsApp with the final total and how to pay.` },
  { label: "Delivery", text: "We deliver across India. Once your parcel leaves, we send you the tracking link." },
];

function Thread({ id, onSent }: { id: string; onSent: () => void }) {
  const [chat, setChat] = useState<Open | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sarees, setSarees] = useState<Saree[]>([]);
  const send = useAction();
  const end = useRef<HTMLDivElement>(null);
  const path = `admin/chats/${encodeURIComponent(id)}`;

  useEffect(() => {
    let live = true;
    const load = () => api<Open>(path).then((c) => live && (setChat(c), setProblem(null)), (e) => live && setProblem(messageOf(e)));
    void load();
    void api<Saree[]>("admin/sarees").then((s) => live && setSarees(s.filter((x) => !x.hidden)), () => {});
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 20_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [path]);
  const count = chat?.messages.length ?? 0;
  useEffect(() => end.current?.scrollIntoView({ block: "nearest" }), [count]);
  const add = (more: string) => setText((t) => (t.trim() ? `${t.trimEnd()}\n${more}` : more));

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-sand-300 bg-white" aria-label={chat ? `Messages with ${chat.name}` : "Messages"}>
      <div className="flex items-center gap-3 border-b border-sand-300/70 px-4 py-2">
        <button type="button" className="min-h-11 text-navy-800 underline underline-offset-4 lg:hidden" onClick={() => go({ chat: null })}>Back</button>
        <p className="min-w-0 flex-1 truncate font-medium text-navy-800">{chat?.name ?? "Opening…"}</p>
        {chat && (
          <a href={`https://ig.me/m/${encodeURIComponent(chat.name)}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 text-navy-800 underline underline-offset-4">
            <InstagramIcon size={18} /> Open in Instagram
          </a>
        )}
      </div>
      <Problem>{problem}</Problem>
      <div className="max-h-[52dvh] min-h-48 space-y-3 overflow-y-auto bg-ivory-100 p-4" aria-live="polite">
        {chat?.messages.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? "justify-end" : ""}`}>
            <div className={`max-w-[82%] rounded-2xl px-4 py-2.5 ${m.mine ? "bg-navy-800 text-white" : "border border-sand-300/70 bg-white"}`}>
              {m.files.map((f) =>
                f.kind === "image" ? (
                  // Instagram's own link, which changes: it can't go through the site's picture sizes.
                  // eslint-disable-next-line @next/next/no-img-element
                  <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer"><img src={f.url} alt="Photo from the customer" className="mb-1.5 max-h-72 rounded-xl" /></a>
                ) : (
                  <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="mb-1.5 block underline underline-offset-4">Open the {f.kind}</a>
                ),
              )}
              {m.link && <a href={m.link} target="_blank" rel="noopener noreferrer" className="block underline underline-offset-4">{m.about === "story" ? "About a story" : "Shared a post"}</a>}
              {m.text && <p className="break-words whitespace-pre-wrap">{m.text}</p>}
              {m.unsupported && <p className="italic">A reel, reaction or sticker. See it with “Open in Instagram”.</p>}
              <p className={`mt-1 text-xs ${m.mine ? "text-white/75" : "text-ink-soft"}`}>{m.at && when(m.at)}</p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {chat && !chat.open && (
        <p className="border-t border-sand-300/70 p-4 text-ink-soft">Instagram lets the shop answer here for 24 hours after the customer&rsquo;s last message. Use “Open in Instagram” above to write now.</p>
      )}
      {chat?.open && (
        <form
          className="space-y-3 border-t border-sand-300/70 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send.run(async () => {
              setChat(await api<Open>(path, { body: { text } }));
              setText("");
              onSent();
            });
          }}
        >
          <div className="flex flex-wrap gap-2">
            <select aria-label="Send a saree" value="" className={`${button.quiet} max-w-full`} onChange={(e) => {
              const s = sarees.find((x) => x.slug === e.target.value);
              if (s) add(`${s.name}${s.price ? `, ${inr(s.price)}` : ""}. See it and order here: ${site.url}/products/${s.slug}/`);
            }}>
              <option value="">Send a saree</option>
              {sarees.map((s) => <option key={s.slug} value={s.slug}>{s.name}{s.stock === 0 ? " (sold out)" : ""}</option>)}
            </select>
            {READY.map((r) => <button key={r.label} type="button" className={button.quiet} onClick={() => add(r.text)}>{r.label}</button>)}
          </div>
          <textarea aria-label="Your answer" rows={3} maxLength={900} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your answer" className={input} />
          <Problem>{send.problem}</Problem>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-soft">You can answer until {when(chat.until)}.</p>
            <button className={button.primary} disabled={send.busy || !text.trim()}>{send.busy ? "Sending…" : "Send"}</button>
          </div>
        </form>
      )}
    </section>
  );
}
