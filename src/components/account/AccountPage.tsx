"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { setMe, signOut, useAccount, type Me } from "@/lib/account";
import { formatPrice } from "@/lib/format";
import { api, messageOf } from "@/lib/shop-api";
import { JoinForm } from "./JoinForm";

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" });
const until = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

const stage = (o: Me["orders"][number]) =>
  o.status === "cancelled" ? "Cancelled" : o.status === "delivered" ? "Delivered" : o.status === "shipped" ? "On its way" : o.payment === "paid" ? "Paid, being packed" : "Waiting for payment";

export function AccountPage() {
  const { me, status } = useAccount();
  const reset = useSearchParams().get("reset");
  if (reset) return <NewPin token={reset} />;
  if (status === "loading") return <p className="container-saaj min-h-[55vh] py-20 text-ink-soft" role="status">Opening your account…</p>;
  if (me) return <Mine me={me} />;
  return (
    <div className="container-saaj grid gap-10 pt-8 pb-16 md:pt-14 md:pb-24 lg:grid-cols-2 lg:gap-20">
      <div>
        <h1 className="text-[2.25rem] leading-[1.06] md:text-[3.5rem]">
          Your <em className="text-rose-600">SAAJ account</em>
        </h1>
        <ul className="mt-6 space-y-3 text-lg leading-relaxed">
          {["Your orders and their tracking in one place", "Your address filled in next time", "First look at new sarees, and offers made for you", "See any saree on you before you buy"].map((t) => (
            <li key={t} className="flex gap-3">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-1 shrink-0 text-rose-600" aria-hidden>
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="self-start rounded-3xl bg-rose-50 p-5 md:p-9">
        <JoinForm />
      </div>
    </div>
  );
}

function NewPin({ token }: { token: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="container-saaj min-h-[55vh] max-w-lg space-y-5 pt-10 pb-24"
      onSubmit={async (e) => {
        e.preventDefault();
        setProblem(null);
        try {
          setMe(await api<Me>("me/reset", { body: { token, pin: String(new FormData(e.currentTarget).get("pin")) } }));
          window.history.replaceState(null, "", window.location.pathname);
        } catch (x) {
          setProblem(messageOf(x));
        }
      }}
    >
      <h1 className="text-[2.25rem]">
        Choose a <em className="text-rose-600">new PIN</em>
      </h1>
      <div>
        <label htmlFor="new-pin" className="mb-1.5 block">6-digit PIN</label>
        <input id="new-pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="new-password" className="field min-h-12" />
      </div>
      {problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{problem}</p>}
      <button className="btn-primary w-full sm:w-auto">Save and sign in</button>
    </form>
  );
}

function Mine({ me }: { me: Me }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = async (body: object) => {
    setProblem(null);
    try {
      setMe(await api<Me>("me", { method: "PATCH", body }));
      setSaved(true);
    } catch (e) {
      setProblem(messageOf(e));
    }
  };
  return (
    <div className="container-saaj pt-8 pb-16 md:pt-14 md:pb-24">
      <h1 className="text-[2.25rem] leading-[1.06] md:text-[3.5rem]">
        Hello, <em className="text-rose-600">{me.name.split(" ")[0] || "there"}</em>
      </h1>
      {me.group === "regular" && <p className="mt-2 text-lg text-ink-soft">Thank you for coming back to us again and again.</p>}

      {me.offers.length > 0 && (
        <section className="mt-8" aria-labelledby="offers-heading">
          <h2 id="offers-heading" className="text-2xl">Offers for you</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {me.offers.map((o) => (
              <li key={o.code} className="flex items-center justify-between gap-4 rounded-2xl bg-rose-50 p-5">
                <div>
                  <p className="text-lg leading-snug text-navy-800">{o.title}</p>
                  <p className="text-ink-soft">{[o.minTotal ? `Orders of ${formatPrice(o.minTotal)} or more` : "", o.endsOn ? `until ${until(o.endsOn)}` : ""].filter(Boolean).join(", ")}</p>
                </div>
                <p className="shrink-0 rounded-lg border border-dashed border-rose-600 px-3 py-2 font-medium text-rose-700 select-all">{o.code}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
        <section aria-labelledby="orders-heading">
          <h2 id="orders-heading" className="text-2xl">Your orders</h2>
          {me.orders.length === 0 ? (
            <div className="mt-3 rounded-2xl bg-ivory-100 p-6">
              <p className="leading-relaxed text-ink-soft">No orders here yet. If you ordered as a guest, open that order&rsquo;s page and save it to your account.</p>
              <Link href="/shop" className="btn-primary mt-5">Shop sarees</Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-sand-300 border-y border-sand-300">
              {me.orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/order?id=${o.id}`} className="flex items-center gap-4 py-4">
                    <span className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl bg-ivory-200">{o.items[0]?.photo && <Image src={o.items[0].photo} alt="" fill sizes="64px" className="object-cover object-top" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-navy-800">{o.items[0]?.name}{o.items.length > 1 && ` and ${o.items.length - 1} more`}</span>
                      <span className="block text-ink-soft">{o.number}, {day.format(new Date(o.createdAt))}</span>
                      <span className={`mt-1 block ${o.status === "cancelled" ? "text-ink-soft" : "text-rose-700"}`}>{stage(o)}</span>
                    </span>
                    <span className="shrink-0">{o.total == null ? "" : formatPrice(o.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="details-heading" className="self-start rounded-2xl bg-ivory-100 p-5 md:p-7">
          <h2 id="details-heading" className="text-2xl">Your details</h2>
          <form className="mt-4 space-y-4" onChange={() => setSaved(false)} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save({ name: f.get("name"), email: f.get("email"), wantsOffers: f.has("wantsOffers"), ...(!me.phone && f.get("phone") && { phone: f.get("phone") }) }); }}>
            <div><label htmlFor="me-name" className="mb-1.5 block">Name</label><input id="me-name" name="name" defaultValue={me.name} required minLength={2} autoComplete="name" className="field" /></div>
            <div><label htmlFor="me-phone" className="mb-1.5 block">Mobile number</label><input id="me-phone" name="phone" defaultValue={me.phone} readOnly={Boolean(me.phone)} type="tel" autoComplete="tel" className={`field ${me.phone ? "!bg-ivory-200" : ""}`} /></div>
            <div><label htmlFor="me-email" className="mb-1.5 block">Email</label><input id="me-email" name="email" type="email" defaultValue={me.email} autoComplete="email" className="field" /></div>
            <label className="flex cursor-pointer items-start gap-3 leading-snug"><input type="checkbox" name="wantsOffers" defaultChecked={me.wantsOffers} className="mt-0.5 size-5 shrink-0 accent-rose-600" />Tell me about new sarees, offers and exhibitions</label>
            {problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{problem}</p>}
            <button className="btn-outline w-full">{saved ? "Saved" : "Save"}</button>
          </form>
          <button type="button" onClick={() => void signOut()} className="mt-4 min-h-11 text-ink-soft underline underline-offset-4">Sign out</button>
        </section>
      </div>
    </div>
  );
}
