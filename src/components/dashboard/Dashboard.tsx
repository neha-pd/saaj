"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api, messageOf } from "@/lib/shop-api";
import { thisIsTheTeam } from "@/lib/visits";
import { Roundel } from "@/components/ui/Logo";
import { Customers } from "./Customers";
import { Desk } from "./desk";
import { Icon, type IconName } from "./icons";
import { Instagram, loadChats, type Chat } from "./Instagram";
import { Orders } from "./Orders";
import { Posters } from "./Posters";
import { Sarees } from "./Sarees";
import { SettingsView } from "./Settings";
import { SignIn } from "./SignIn";
import { Today } from "./Today";
import type { Staff, Summary } from "./types";
import { PageTitle, button, textButton, when } from "./ui";
import { Visitors } from "./Visitors";
import { Website } from "./Website";

const TABS = [
  { id: "today", label: "Today" },
  { id: "orders", label: "Orders" },
  { id: "sarees", label: "Sarees" },
  { id: "customers", label: "Customers" },
  { id: "instagram", label: "Instagram" },
  { id: "website", label: "Website" },
  { id: "posters", label: "Posters" },
  { id: "visitors", label: "Visitors" },
  { id: "settings", label: "Settings" },
  // Phones only: the pages that don't fit in the bar.
  { id: "more", label: "More" },
] as const satisfies { id: IconName; label: string }[];
type Tab = (typeof TABS)[number]["id"];
/** The bar on phones. Everything else is under More. */
const BAR: Tab[] = ["today", "orders", "sarees", "instagram", "more"];
const MORE_COLOURS = ["var(--sun)", "var(--mint)", "var(--blush)", "var(--blue)", "var(--coral)"];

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
  // Older links to a list of orders have no tab in them.
  const tab: Tab = TABS.find((t) => t.id === params.get("tab"))?.id ?? (params.has("queue") || params.has("q") ? "orders" : "today");
  const [summary, setSummary] = useState<Summary | null>(null);
  /** Goes up whenever something changed, so lists reload. */
  const [version, setVersion] = useState(0);
  useEffect(thisIsTheTeam, []);
  /** Instagram customers waiting for an answer. The Instagram page keeps the number right while it is open. */
  const [chats, setChats] = useState<Chat[]>([]);
  const [waitingChats, setWaitingChats] = useState(0);
  useEffect(() => {
    const load = () =>
      document.visibilityState === "visible" &&
      void loadChats().then(
        (r) => {
          setChats(r.chats.filter((c) => c.waiting));
          setWaitingChats(r.waiting);
        },
        () => {},
      );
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

  const fresh = summary?.newOrders ?? 0;
  useEffect(() => {
    document.title = fresh ? `(${fresh}) SAAJ dashboard` : "SAAJ dashboard";
  }, [fresh]);

  /** A fresh page, without what was open in the one before. */
  const open = (id: Tab) => {
    for (const k of [...new URLSearchParams(window.location.search).keys()]) if (k !== "tab") go({ [k]: null }, true);
    go({ tab: id === "today" ? null : id });
    window.scrollTo(0, 0);
  };
  // Every order that waits for the team, once: a new order is in the server's "to collect" too.
  const news: Partial<Record<Tab, number>> = { orders: summary ? summary.toCollect + summary.toShip : 0, instagram: waitingChats };
  const badge = (id: Tab) =>
    news[id] ? (
      <span className="dh-n">
        {news[id]! > 99 ? "99+" : news[id]}
        <span className="sr-only"> waiting</span>
      </span>
    ) : null;
  const isOwner = staff.role === "owner";
  const link = (id: Tab, label: string, on: boolean) => (
    <button key={id} type="button" aria-current={on ? "page" : undefined} onClick={() => open(id)}>
      <Icon name={id} />
      {label}
      {badge(id)}
    </button>
  );

  return (
    <Desk tab={tab} version={version} changed={changed}>
      <div className="dh-app bg-ivory-100 text-ink max-lg:-mb-[calc(4rem+env(safe-area-inset-bottom))]">
        <nav aria-label="Dashboard" className="dh-rail">
          <div className="dh-brand">
            <Roundel />
            <span>SAAJ</span>
          </div>
          {TABS.filter((t) => t.id !== "more").map((t) => link(t.id, t.label, tab === t.id))}
          <Link href="/" className="dh-shop">
            <Icon name="shop" />
            See the shop
          </Link>
        </nav>
        <div className="dh-main min-w-0 max-[799px]:!pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
          {summary?.closed && tab !== "settings" && (
            <p role="status" className="mb-4 flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-sun py-1 pr-2 pl-4 leading-snug font-semibold">
              {summary.closed.opensAt ? `The shop is closed for visitors. It opens by itself on ${when(summary.closed.opensAt)}.` : "The shop is closed for visitors."}
              <button type="button" className={textButton} onClick={() => open("settings")}>{isOwner ? "Open it or change this" : "See Settings"}</button>
            </p>
          )}
          {tab === "today" && <Today staff={staff} summary={summary} chats={chats} version={version} onOpen={open} />}
          {tab === "orders" && <Orders summary={summary} version={version} />}
          {tab === "sarees" && <Sarees version={version} changed={changed} isOwner={isOwner} />}
          {tab === "customers" && <Customers version={version} />}
          {tab === "instagram" && <Instagram isOwner={isOwner} onWaiting={setWaitingChats} />}
          {tab === "posters" && <Posters />}
          {tab === "visitors" && <Visitors />}
          {tab === "website" && <Website />}
          {tab === "settings" && <SettingsView staff={staff} closed={summary ? (summary.closed ?? null) : undefined} onChanged={changed} onSignedOut={onSignedOut} />}
          {tab === "more" && (
            <>
              <PageTitle title="More" />
              <div className="dh-more grid grid-cols-2 gap-2.5">
                {TABS.filter((t) => !BAR.includes(t.id)).map((t, i) => (
                  <button key={t.id} type="button" onClick={() => open(t.id)} style={{ "--b": MORE_COLOURS[i] } as React.CSSProperties}>
                    <Icon name={t.id} />
                    {t.label}
                  </button>
                ))}
                <Link href="/" className="flex min-h-24 flex-col justify-between rounded-[10px] bg-white p-3.5 pb-2.5 text-[1.1rem] font-bold">
                  <Icon name="shop" />
                  See the shop
                </Link>
              </div>
            </>
          )}
        </div>
        <nav aria-label="Dashboard, phone" className="dh-tabs">
          {BAR.map((id) => link(id, TABS.find((t) => t.id === id)!.label, tab === id || (id === "more" && !BAR.includes(tab))))}
        </nav>
      </div>
    </Desk>
  );
}
