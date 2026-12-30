"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { messageOf } from "@/lib/shop-api";
import type { OrderRow } from "./types";

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const clock = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const when = (iso: string) => clock.format(new Date(iso));

/** Whether that much time has gone by. */
export const olderThan = (iso: string, ms: number) => Date.now() - Date.parse(iso) > ms;

/** "5 min ago", "3 hours ago", "yesterday", "12 days ago" */
export function ago(iso: string) {
  const min = Math.max(0, (Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${Math.floor(min)} min ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** Every text field, list and note box. Give it a label with <Field>. */
export const input = "field";
export const button = {
  primary: "btn-primary",
  quiet: "btn-outline",
  whatsapp: "btn-whatsapp",
  danger: "btn text-rose-700 underline underline-offset-4 hover:bg-rose-50",
};
/** Underlined words that act. */
export const textButton = "inline-flex min-h-11 items-center pt-0.5 text-left font-semibold text-navy-800 underline underline-offset-4 transition-colors hover:text-rose-600 disabled:opacity-50";

/** A chip that is on or off. */
export const choice = (on: boolean) =>
  `inline-flex min-h-11 items-center justify-center rounded-lg border-[1.5px] px-4 pt-1 pb-0.5 text-center font-semibold transition-colors disabled:opacity-50 ${on ? "border-navy-800 bg-navy-800 text-white" : "border-navy-800/25 bg-white text-navy-800 hover:border-navy-800"}`;
export const wa = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

/** A field with its name above it, a hint under it, and what is wrong with it when something is. */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children(id)}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {hint && <p className="mt-1.5 text-[0.95rem] leading-snug text-ink-soft">{hint}</p>}
    </div>
  );
}

export const Problem = ({ children }: { children: React.ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-lg border-[1.5px] border-rose-600/50 bg-rose-50 px-4 pt-3 pb-2.5 leading-snug font-semibold text-rose-700">
      {children}
    </p>
  ) : null;

export const Panel = ({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="rounded-xl bg-white p-5">
    {title && (
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-[1.45rem]">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);

/** The name of a page, a line under it, and what can be done there. */
export const PageTitle = ({ title, line, children }: { title: string; line?: React.ReactNode; children?: React.ReactNode }) => (
  <header className="dh-title">
    <div>
      <h1 className="text-[clamp(2.1rem,3.4vw,3.2rem)]">{title}</h1>
      {line && <p>{line}</p>}
    </div>
    {children && <div className="dh-row flex gap-2.5">{children}</div>}
  </header>
);

/** A photo at the size the style sheet gives it, or a quiet block when there is none. */
export const Pic = ({ src, className = "" }: { src: string | null | undefined; className?: string }) =>
  src ? <Image src={src} alt="" width={168} height={216} className={className} /> : <span aria-hidden className={`block bg-ivory-200 ${className}`} />;

/** Runs one change at a time and keeps its error next to the button that caused it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    try {
      await work();
      return true;
    } catch (e) {
      setProblem(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, run };
}

/** A button that asks once more before doing something that can't be undone. */
export function ConfirmButton({ label, ask, yes, onYes, disabled }: { label: string; ask: string; yes: string; onYes: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) first.current?.focus();
  }, [asking]);
  if (!asking) {
    return (
      <button type="button" className={button.danger} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="rounded-xl border-[1.5px] border-rose-600/50 bg-rose-50 p-4" role="group" aria-label={ask}>
      <p className="leading-snug font-semibold text-ink">{ask}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button ref={first} type="button" className={button.quiet} onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button type="button" className={button.primary} disabled={disabled} onClick={() => (setAsking(false), onYes())}>
          {yes}
        </button>
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={button.quiet}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          window.prompt("Copy this:", text);
        }
      }}
    >
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}

const TONE = { rose: "bg-blush", gold: "bg-sun", green: "bg-coral", navy: "bg-sky", plain: "bg-mint", grey: "bg-ivory-200" };

/** One phrase that says where an order stands. */
export function standing(o: Pick<OrderRow, "status" | "payment" | "due" | "paid">): { text: string; tone: keyof typeof TONE } {
  if (o.status === "cancelled") return o.paid > 0 ? { text: `Refund ${inr(o.paid)}`, tone: "rose" } : { text: "Cancelled", tone: "grey" };
  if (o.payment === "price_needed") return { text: "Set the price", tone: "rose" };
  if (o.payment !== "paid") {
    const sent = o.status === "shipped" || o.status === "delivered" ? `, ${o.status}` : "";
    return { text: `Collect ${inr(o.due!)}${sent}`, tone: "gold" };
  }
  if (o.status === "shipped") return { text: "On the way", tone: "navy" };
  if (o.status === "delivered") return { text: "Delivered", tone: "plain" };
  return { text: "Paid, ready to pack", tone: "green" };
}

export function Standing({ order }: { order: Parameters<typeof standing>[0] }) {
  const { text, tone } = standing(order);
  return <span className={`inline-block rounded-[5px] px-2.5 pt-1 pb-px text-[0.95rem] leading-snug font-bold whitespace-nowrap text-ink ${TONE[tone]}`}>{text}</span>;
}

/** Saves a list as a file Excel and Google Sheets open. */
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  // A leading = + - @ would run as a formula in Excel, so such text gets a ' in front.
  const cell = (v: string | number | null) => {
    const s = v == null ? "" : String(v);
    const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
