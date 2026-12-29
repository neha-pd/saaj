"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api, messageOf } from "@/lib/shop-api";
import { Orders } from "./Orders";
import { Sarees } from "./Sarees";
import { SettingsView } from "./Settings";
import { SignIn } from "./SignIn";
import type { Staff, Summary } from "./types";
import { button } from "./ui";
import { Website } from "./Website";

const TABS = [
  { id: "orders", label: "Orders" },
  { id: "sarees", label: "Sarees" },
  { id: "website", label: "Website" },
  { id: "settings", label: "Settings" },
] as const;

/** Moves around the dashboard by changing the address, so Back and shared links work. */
export function go(params: Record<string, string | null>, replace = false) {
  const next = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(params)) {
    if (v == null || v === "") next.delete(k);
    else next.set(k, v);
  }
  const url = `${window.location.pathname}${next.size ? `?${next}` : ""}`;
  if (replace) window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}

export function Dashboard() {
  const [session, setSession] = useState<{ staff: Staff | null; needsSetup: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(() => {
    setProblem(null);
    api<{ staff: Staff | null; needsSetup: boolean }>("admin/session").then(setSession, (e) => setProblem(messageOf(e)));
  }, []);
  useEffect(() => {
    api<{ staff: Staff | null; needsSetup: boolean }>("admin/session").then(setSession, (e) => setProblem(messageOf(e)));
  }, []);

  if (problem) {
    return (
      <div className="grid min-h-[70dvh] place-items-center px-4 text-center">
        <div>
          <p>{problem}</p>
          <button type="button" className={`${button.primary} mt-4`} onClick={load}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!session) return <p className="grid min-h-[70dvh] place-items-center text-ink-soft" role="status">Opening the dashboard…</p>;
  if (!session.staff) return <SignIn needsSetup={session.needsSetup} onDone={(staff) => setSession({ staff, needsSetup: false })} />;
  return <SignedIn staff={session.staff} onSignedOut={() => setSession({ staff: null, needsSetup: false })} />;
}

function SignedIn({ staff, onSignedOut }: { staff: Staff; onSignedOut: () => void }) {
  const params = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("tab"))?.id ?? "orders";
  const [summary, setSummary] = useState<Summary | null>(null);
  /** Goes up whenever something changed, so lists reload. */
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    const load = () =>
      api<Summary>("admin/summary").then(
        (s) => live && setSummary(s),
        (e) => live && e instanceof ApiError && e.status === 401 && onSignedOut(),
      );
    void load();
    return () => void (live = false);
  }, [version, onSignedOut]);

  // New orders show up by themselves while the page is open.
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && changed();
    const timer = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [changed]);

  const waiting = summary?.newOrders ?? 0;
  useEffect(() => {
    document.title = waiting ? `(${waiting}) SAAJ dashboard` : "SAAJ dashboard";
  }, [waiting]);

  const tabs = (className: string, item: (active: boolean) => string) => (
    <nav aria-label="Dashboard" className={className}>
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-current={tab === t.id ? "page" : undefined}
          onClick={() => go({ tab: t.id === "orders" ? null : t.id, order: null, saree: null, add: null })}
          className={item(tab === t.id)}
        >
          {t.label}
          {t.id === "orders" && waiting > 0 && (
            <span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-rose-600 px-1.5 text-xs leading-5 text-white">
              {waiting}
              <span className="sr-only"> new</span>
            </span>
          )}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-ivory-50 pb-6">
      <header className="sticky top-0 z-30 border-b border-navy-950 bg-navy-800 text-ivory-50">
        <div className="mx-auto flex max-w-[1500px] items-center gap-6 px-4 sm:px-6">
          <p className="py-3 font-display text-2xl">SAAJ</p>
          {tabs("hidden self-stretch lg:flex", (active) => `px-4 text-[0.95rem] ${active ? "bg-navy-950 text-white" : "text-ivory-100/80 hover:text-white"}`)}
          <p className="ml-auto text-sm text-ivory-100/80">{staff.name}</p>
          <Link href="/" className="text-sm text-ivory-50 underline underline-offset-4">
            View shop
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6">
        {tab === "orders" && <Orders summary={summary} version={version} changed={changed} />}
        {tab === "sarees" && <Sarees version={version} changed={changed} isOwner={staff.role === "owner"} />}
        {tab === "website" && <Website isOwner={staff.role === "owner"} />}
        {tab === "settings" && <SettingsView staff={staff} onSignedOut={onSignedOut} />}
      </main>
      {tabs(
        "fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-sand-300 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden",
        (active) => `min-h-15 text-[0.95rem] ${active ? "font-medium text-navy-800 shadow-[inset_0_2px_0_var(--color-navy-800)]" : "text-ink-soft"}`,
      )}
    </div>
  );
}
