"use client";

import { useEffect, useId, useRef, useState } from "react";
import { messageOf } from "@/lib/shop-api";
import type { OrderRow } from "./types";

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const clock = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const when = (iso: string) => clock.format(new Date(iso));

export const input = "w-full min-h-11 rounded-xl border border-sand-300 bg-white px-3 py-2 text-base text-ink placeholder:text-ink-soft/70 focus:border-navy-800 focus:outline-none";
const base = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[0.95rem] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const button = {
  primary: `${base} bg-navy-800 text-ivory-50 hover:bg-navy-950`,
  quiet: `${base} border border-sand-300 bg-white text-navy-800 hover:border-navy-800`,
  whatsapp: `${base} bg-[#1f7a4d] text-white hover:bg-[#17603c]`,
  danger: `${base} text-rose-700 hover:bg-rose-50`,
};

/** A chip that is on or off. */
export const choice = (on: boolean) =>
  `min-h-11 rounded-xl border px-3 py-2 text-[0.95rem] transition-colors disabled:opacity-50 ${on ? "border-navy-800 bg-navy-100 font-medium text-navy-800" : "border-sand-300 bg-white text-ink hover:border-navy-800"}`;
export const wa = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-navy-800">
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export const Problem = ({ children }: { children: React.ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-xl border border-rose-600/40 bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {children}
    </p>
  ) : null;

export const Panel = ({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-sand-300 bg-white p-4 sm:p-5">
    {title && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="!font-sans text-base !font-medium">{title}</h3>
        {action}
      </div>
    )}
    {children}
  </section>
);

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
    <div className="rounded-2xl border border-rose-600/40 bg-rose-50 p-3" role="group" aria-label={ask}>
      <p className="text-sm text-ink">{ask}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button ref={first} type="button" className={button.quiet} onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button type="button" className={`${button.quiet} !border-rose-600 !text-rose-700`} disabled={disabled} onClick={() => (setAsking(false), onYes())}>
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

const TONE = { rose: "bg-rose-50 text-rose-700", gold: "bg-[#f8efdb] text-[#6b4f17]", green: "bg-[#e4f1e9] text-[#17603c]", navy: "bg-navy-100 text-navy-800", plain: "bg-ivory-200 text-ink-soft" };

/** One phrase that says where an order stands. */
export function standing(o: Pick<OrderRow, "status" | "payment" | "due" | "paid">): { text: string; tone: keyof typeof TONE } {
  if (o.status === "cancelled") return o.paid > 0 ? { text: `Refund ${inr(o.paid)}`, tone: "rose" } : { text: "Cancelled", tone: "plain" };
  if (o.payment === "price_needed") return { text: "Set the price", tone: "rose" };
  if (o.payment !== "paid") {
    const sent = o.status === "shipped" || o.status === "delivered" ? `, ${o.status}` : "";
    return { text: `Collect ${inr(o.due!)}${sent}`, tone: "gold" };
  }
  if (o.status === "shipped") return { text: "On the way", tone: "navy" };
  if (o.status === "delivered") return { text: "Delivered", tone: "plain" };
  return { text: "Paid, ready to ship", tone: "green" };
}

export function Standing({ order }: { order: Parameters<typeof standing>[0] }) {
  const { text, tone } = standing(order);
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm whitespace-nowrap ${TONE[tone]}`}>{text}</span>;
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
