"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api, messageOf } from "@/lib/shop-api";
import { thisIsTheTeam } from "@/lib/visits";
import { BagIcon, FilterIcon, GlobeIcon, InstagramIcon, ShopIcon, UserIcon } from "@/components/ui/Icons";
import { Roundel } from "@/components/ui/Logo";
import { Customers } from "./Customers";
import { Instagram, loadChats } from "./Instagram";
import { Orders } from "./Orders";
import { Posters } from "./Posters";
import { Sarees } from "./Sarees";
import { SettingsView } from "./Settings";
import { SignIn } from "./SignIn";
import type { Staff, Summary } from "./types";
import { button } from "./ui";
import { Visitors } from "./Visitors";
import { Website } from "./Website";

const TABS = [
  { id: "orders", label: "Orders", icon: BagIcon },
  { id: "sarees", label: "Sarees", icon: ShopIcon },
  { id: "customers", label: "Customers", icon: UserIcon },
  { id: "instagram", label: "Instagram", icon: InstagramIcon },
  { id: "website", label: "Website", icon: GlobeIcon },
  // On phones Posters and Visitors are reached from Website, so six tabs fit the bar.
  { id: "posters", label: "Posters", icon: null },
  { id: "visitors", label: "Visitors", icon: null },
  { id: "settings", label: "Settings", icon: FilterIcon },
] as const;
type Tab = (typeof TABS)[number]["id"];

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
  useEffect(thisIsTheTeam, []);
  /** Instagram customers waiting for an answer. */
  const [chats, setChats] = useState(0);
  useEffect(() => {
    const load = () => document.visibilityState === "visible" && void loadChats().then((r) => setChats(r.waiting), () => {});
    load();
    const timer = setInterval(load, 120_000);
    return () => clearInterval(timer);
  }, []);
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

  /** A fresh tab, without what was open in the one before. */
  const open = (id: Tab) => {
    for (const k of [...new URLSearchParams(window.location.search).keys()]) if (k !== "tab") go({ [k]: null }, true);
    go({ tab: id === "orders" ? null : id });
    window.scrollTo(0, 0);
  };
  const news: Partial<Record<Tab, number>> = { orders: waiting, instagram: chats };
  const badge = (id: Tab) =>
    news[id] ? (
      <span className="grid min-w-5 place-items-center rounded-full bg-rose-600 px-1.5 text-xs leading-5 text-white">
        {news[id]}
        <span className="sr-only"> new</span>
      </span>
    ) : null;

  return (
    <div className="min-h-dvh bg-ivory-100 pb-8 max-lg:-mb-16 max-lg:pb-24">
      <header className="sticky top-0 z-30 border-b border-sand-300 bg-white">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6">
          <Roundel className="size-10" />
          <p className="font-display text-[1.6rem] leading-none text-navy-800">SAAJ</p>
          <nav aria-label="Dashboard" className="ml-6 hidden gap-1 lg:flex">
            {TABS.map((t) => (
              <button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined} onClick={() => open(t.id)} className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 transition-colors ${tab === t.id ? "bg-navy-800 text-white" : "text-navy-800 hover:bg-navy-100"}`}>
                {t.label}
                {badge(t.id)}
              </button>
            ))}
          </nav>
          <p className="ml-auto truncate text-ink-soft max-sm:hidden">{staff.name}</p>
          <Link href="/" className="flex min-h-11 shrink-0 items-center rounded-full border border-sand-300 px-4 text-[0.95rem] text-navy-800 hover:border-navy-800 max-sm:ml-auto">
            View shop
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6">
        {tab === "orders" && <Orders summary={summary} version={version} changed={changed} />}
        {tab === "sarees" && <Sarees version={version} changed={changed} isOwner={staff.role === "owner"} />}
        {tab === "customers" && <Customers version={version} />}
        {tab === "instagram" && <Instagram isOwner={staff.role === "owner"} onWaiting={setChats} />}
        {tab === "posters" && <Posters />}
        {tab === "visitors" && <Visitors />}
        {tab === "website" && <Website />}
        {tab === "settings" && <SettingsView staff={staff} onSignedOut={onSignedOut} />}
      </main>
      <nav aria-label="Dashboard tabs" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-sand-300 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map((t) => {
          if (!t.icon) return null;
          const on = tab === t.id || (t.id === "website" && (tab === "posters" || tab === "visitors"));
          return (
            <button key={t.id} type="button" aria-current={on ? "page" : undefined} onClick={() => open(t.id)} className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.75rem] font-medium ${on ? "text-rose-600" : "text-navy-800"}`}>
              <t.icon size={23} />
              {t.label}
              <span className="absolute top-1.5 left-1/2 ml-1.5">{badge(t.id)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
