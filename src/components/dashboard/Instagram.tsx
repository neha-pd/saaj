"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRightIcon, InstagramIcon } from "@/components/ui/Icons";
import { api, messageOf } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { go } from "./Dashboard";
import { InstagramPanel } from "./InstagramPanel";
import type { Saree } from "./types";
import { Field, PageTitle, Problem, ago, button, choice, input, inr, textButton, useAction, when } from "./ui";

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
    <div>
      <PageTitle title="Instagram">
        <div role="group" aria-label="Instagram" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!reels} className={choice(!reels)} onClick={() => go({ view: null }, true)}>Messages</button>
          <button type="button" aria-pressed={reels} className={choice(reels)} onClick={() => go({ view: "reels", chat: null }, true)}>Reels on the website</button>
        </div>
      </PageTitle>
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
      {!chats && !problem && <p className="rounded-xl bg-white px-5 py-14 text-center text-ink-soft" role="status">Opening the messages. The first time takes a few seconds…</p>}
      {chats && (
        <div className={`dh-chat grid-rows-[minmax(0,1fr)] ${chosen ? "dh-open" : ""}`}>
          <ul className="dh-people">
            {chats.length === 0 && <li className="p-5 text-ink-soft">No messages yet.</li>}
            {chats.map((c, i) => (
              <li key={c.id}>
                <button type="button" aria-current={c.id === chosen ? "true" : undefined} onClick={() => go({ chat: c.id })} className="text-left">
                  <span aria-hidden className="dh-av uppercase" style={{ "--b": `var(${WALLS[i % WALLS.length]})` } as CSSProperties}>{c.name[0]}</span>
                  <span className="min-w-0">
                    <b className={`block truncate ${c.waiting ? "font-bold" : "font-semibold"}`}>{c.name}</b>
                    <p>{c.last}</p>
                  </span>
                  {c.waiting ? <span className="dh-wait" role="img" aria-label="Waiting for an answer" /> : <span className="text-[0.95rem] text-ink-soft">{c.at && ago(c.at)}</span>}
                </button>
              </li>
            ))}
            {list?.older && (
              <li className="p-3">
                <button type="button" className={`${button.quiet} !flex w-full !pt-0.5 !pb-0`} disabled={longer} onClick={() => {
                  more = true;
                  setLonger(true);
                  void load().finally(() => setLonger(false));
                }}>
                  {longer ? "Getting older ones…" : "Show older"}
                </button>
              </li>
            )}
          </ul>
          {chosen ? <Thread key={chosen} id={chosen} onSent={load} /> : <p className="hidden place-content-center p-10 text-center text-lg text-ink-soft min-[800px]:grid">Choose a conversation.</p>}
        </div>
      )}
      <p className="mt-4 text-ink-soft">Messages are read from Instagram and never saved in the shop. Posting, stories and comments stay in the Instagram app.</p>
    </>
  );
}

const WALLS = ["--sun", "--mint", "--blush", "--blue", "--coral"];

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
  useEffect(() => {
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [count]);
  const add = (more: string) => setText((t) => (t.trim() ? `${t.trimEnd()}\n${more}` : more));

  return (
    <section className="dh-talk" aria-label={chat ? `Messages with ${chat.name}` : "Messages"}>
      <div className="dh-hd">
        <button type="button" className="dh-x" onClick={() => go({ chat: null })} aria-label="Back to all messages"><ArrowRightIcon size={20} className="rotate-180" /></button>
        <h2 className="min-w-0 flex-1 truncate text-xl">{chat?.name ?? "Opening…"}</h2>
        {chat && (
          <a href={`https://ig.me/m/${encodeURIComponent(chat.name)}`} target="_blank" rel="noopener noreferrer" className={`${textButton} shrink-0 gap-2`}>
            <InstagramIcon size={20} /> <span className="max-sm:sr-only">Open in Instagram</span>
          </a>
        )}
      </div>
      {/* Newest at the bottom, like in Instagram. */}
      <div className="dh-msgs" aria-live="polite">
        <Problem>{problem}</Problem>
        {chat?.messages.map((m) => (
          <div key={m.id} className={`dh-msg ${m.mine ? "dh-me" : ""}`}>
            {m.files.map((f) =>
              f.kind === "image" ? (
                // Instagram's own link, which changes: it can't go through the site's picture sizes.
                // eslint-disable-next-line @next/next/no-img-element
                <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer"><img src={f.url} alt="Photo from the customer" className="mb-1.5 max-h-72 rounded-lg" /></a>
              ) : (
                <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="mb-1.5 block underline underline-offset-4">Open the {f.kind}</a>
              ),
            )}
            {m.link && <a href={m.link} target="_blank" rel="noopener noreferrer" className="block underline underline-offset-4">{m.about === "story" ? "About a story" : "Shared a post"}</a>}
            {m.text && <p className="break-words whitespace-pre-wrap">{m.text}</p>}
            {m.unsupported && <p className="italic">A reel, reaction or sticker. See it with “Open in Instagram”.</p>}
            <p className={`mt-0.5 text-sm ${m.mine ? "text-white/80" : "text-ink-soft"}`}>{m.at && when(m.at)}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      {chat && !chat.open ? (
        <p className="border-t border-sand-300 p-4 text-ink-soft">Instagram lets the shop answer here for 24 hours after the customer&rsquo;s last message. Use “Open in Instagram” above to write now.</p>
      ) : chat ? (
        <form
          className="grid gap-3 border-t border-sand-300 p-4"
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
            {READY.map((r) => <button key={r.label} type="button" className={choice(false)} onClick={() => add(r.text)}>{r.label}</button>)}
            <select aria-label="Send a saree" value="" className={`${input} !min-h-11 !w-auto min-w-44 flex-1 font-semibold`} onChange={(e) => {
              const s = sarees.find((x) => x.slug === e.target.value);
              if (s) add(`${s.name}${s.price ? `, ${inr(s.price)}` : ""}. See it and order here: ${site.url}/products/${s.slug}/`);
            }}>
              <option value="">Send a saree</option>
              {sarees.map((s) => <option key={s.slug} value={s.slug}>{s.name}{s.stock === 0 ? " (sold out)" : ""}</option>)}
            </select>
          </div>
          <div className="grid items-end gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Field label="Your answer">{(id) => <textarea id={id} rows={2} maxLength={900} value={text} onChange={(e) => setText(e.target.value)} className={input} />}</Field>
            <button className={`${button.primary} !min-h-13`} disabled={send.busy || !text.trim()}>{send.busy ? "Sending…" : "Send"}</button>
          </div>
          <Problem>{send.problem}</Problem>
          <p className="text-[0.95rem] text-ink-soft">You can answer until {when(chat.until)}.</p>
        </form>
      ) : <span />}
    </section>
  );
}
