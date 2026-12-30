"use client";

import Image from "next/image";
import { useState } from "react";
import { api } from "@/lib/shop-api";
import { dateRange } from "@/lib/site-content";
import type { NoticeEntry } from "./content-bits";
import { go } from "./Dashboard";
import { PhotoButton } from "./PhotoButton";
import { ConfirmButton, Field, Problem, button, input, useAction } from "./ui";

const PLACES = [
  { key: "inPopup", label: "Popup", hint: "once per visitor" },
  { key: "inHome", label: "Home page", hint: "on top of the stalls" },
  { key: "inBar", label: "Top line", hint: "on every page" },
] as const;

/** Exhibitions, popups and the line at the very top. These save by themselves, apart from the home page's draft. */
export function Notices({ list, onChange }: { list: NoticeEntry[]; onChange: (list: NoticeEntry[]) => void }) {
  const [editing, setEditing] = useState<NoticeEntry | "new" | null>(null);
  const { busy, problem, run } = useAction();
  if (editing) return <NoticeForm entry={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={(l) => (onChange(l), setEditing(null))} />;
  return (
    <>
      <p>Your next stall, a new collection or an offer. Choose where it shows. These go on the website as soon as you save them.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button.primary} onClick={() => setEditing("new")}>
          Add one
        </button>
        <button type="button" className={button.quiet} onClick={() => go({ tab: "posters" })}>
          Make a poster
        </button>
      </div>
      {list.length === 0 ? (
        <p className="text-ink-soft">Nothing yet.</p>
      ) : (
        <ul className="divide-y divide-sand-300">
          {list.map((n) => (
            <li key={n.id} className="flex gap-3 py-3">
              <span className="relative h-22 w-18 shrink-0 overflow-hidden rounded-md bg-ivory-200">{n.photo && <Image src={n.photo} alt="" fill sizes="72px" className="object-cover" />}</span>
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-snug font-bold">{n.title}</p>
                <p className="text-ink-soft">{[dateRange(n), n.place].filter(Boolean).join(", ")}</p>
                <p className={n.active && !n.over ? "font-semibold text-[#17603c]" : "text-ink-soft"}>
                  {n.over ? "Over, no longer shown" : !n.active ? "Switched off" : `Showing: ${PLACES.filter((p) => n[p.key]).map((p) => p.label.toLowerCase()).join(", ") || "nowhere yet"}`}
                </p>
                <div className="mt-2 flex flex-wrap items-start gap-2">
                  <button type="button" className={button.quiet} onClick={() => setEditing(n)}>
                    Change
                  </button>
                  {!n.over && (
                    <button type="button" className={button.quiet} disabled={busy} onClick={() => run(async () => onChange(await api<NoticeEntry[]>(`admin/notices/${n.id}`, { method: "PATCH", body: { active: !n.active } })))}>
                      {n.active ? "Switch off" : "Switch on"}
                    </button>
                  )}
                  <ConfirmButton label="Delete" ask={`Delete “${n.title}”?`} yes="Delete" disabled={busy} onYes={() => void run(async () => onChange(await api<NoticeEntry[]>(`admin/notices/${n.id}`, { method: "DELETE" })))} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Problem>{problem}</Problem>
    </>
  );
}

function NoticeForm({ entry, onClose, onSaved }: { entry?: NoticeEntry; onClose: () => void; onSaved: (list: NoticeEntry[]) => void }) {
  const [photo, setPhoto] = useState(entry?.photo ?? "");
  // Swapping a poster for an ordinary photo brings the words back beside it.
  const isPoster = Boolean(entry?.isPoster && photo === entry.photo);
  const { busy, problem, run } = useAction();
  const text = (name: keyof NoticeEntry & string, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => <input id={id} name={name} defaultValue={(entry?.[name] as string) ?? ""} className={input} {...more} />}
    </Field>
  );
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const str = (k: string) => String(f.get(k) ?? "").trim();
        const body = {
          title: str("title"), message: str("message"), place: str("place"), timing: str("timing"), startsOn: str("startsOn"), endsOn: str("endsOn"), buttonLabel: str("buttonLabel"), buttonLink: str("buttonLink"),
          photo, isPoster, inPopup: f.has("inPopup"), inHome: f.has("inHome"), inBar: f.has("inBar"), active: true,
        };
        void run(async () => onSaved(await api<NoticeEntry[]>(entry ? `admin/notices/${entry.id}` : "admin/notices", { method: entry ? "PATCH" : "POST", body })));
      }}
    >
      <h3 className="text-xl">{entry ? "Change it" : "Add a stall, popup or offer"}</h3>
      {text("title", "Title", { required: true, maxLength: 80 }, "For example, Sankranti exhibition")}
      <div className="grid grid-cols-2 gap-3">
        {text("startsOn", "First day", { type: "date" })}
        {text("endsOn", "Last day", { type: "date" })}
      </div>
      <p className="-mt-2 text-ink-soft">It leaves the site by itself after the last day. No dates means it stays until you switch it off.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {text("place", "Place (optional)", { maxLength: 160 }, "Hall, town and stall number")}
        {text("timing", "Timing (optional)", { maxLength: 80 }, "For example, 11 am to 8 pm")}
      </div>
      <Field label="Message (optional)">{(id) => <textarea id={id} name="message" rows={3} maxLength={400} defaultValue={entry?.message} className={input} />}</Field>
      {isPoster && <p className="rounded-lg bg-ivory-100 px-4 py-3 text-ink-soft">This one shows your poster. If you change the dates or place here, make a new poster too.</p>}
      <div>
        <p className="field-label">Photo (optional)</p>
        <div className="flex flex-wrap items-center gap-3">
          {photo && (
            <span className="relative size-24 shrink-0 overflow-hidden rounded-md bg-ivory-200">
              <Image src={photo} alt="" fill sizes="96px" className="object-cover" />
            </span>
          )}
          <PhotoButton label={photo ? "Change photo" : "Add a photo"} onPhoto={setPhoto} />
          {photo && (
            <button type="button" className={button.danger} onClick={() => setPhoto("")}>
              Remove
            </button>
          )}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {text("buttonLabel", "Button (optional)", { maxLength: 30 }, "For example, Get directions")}
        {text("buttonLink", "Button opens", { maxLength: 500 }, "A page such as /shop, or a full https link.")}
      </div>
      <fieldset>
        <legend className="field-label">Where it shows</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {PLACES.map((p) => (
            <label key={p.key} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-[1.5px] border-navy-800/35 bg-white px-3 py-2 has-checked:border-navy-800 has-checked:bg-navy-100 has-focus-visible:outline-2 has-focus-visible:outline-rose-600">
              <input type="checkbox" name={p.key} defaultChecked={entry ? entry[p.key] : true} className="size-5 shrink-0 accent-navy-800" />
              <span className="leading-tight font-semibold">
                {p.label}
                <span className="block font-normal text-ink-soft">{p.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Problem>{problem}</Problem>
      <div className="flex gap-2">
        <button className={`${button.primary} flex-1`} disabled={busy}>
          {busy ? "Saving…" : entry ? "Save" : "Save and show it"}
        </button>
        <button type="button" className={button.quiet} onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
