"use client";

import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { Daily } from "./Daily";
import { go } from "./Dashboard";
import { PageTitle, Pic, Problem, choice, textButton } from "./ui";

type Pair = { now: number; before: number };
type Report = { days: number; daily: { day: string; visits: number }[]; visits: Pair; views: Pair; bags: Pair; orders: Pair; sources: { from: string; visits: number }[]; sarees: { slug: string; name: string; photo: string | null; views: number; bags: number; ordered: number }[] };

const n = (v: number) => v.toLocaleString("en-IN");

/** Who comes to the shop, from where, and what they look at. */
export function Visitors() {
  const [days, setDays] = useState<7 | 30>(7);
  const [report, setReport] = useState<Report | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api<Report>(`admin/visits?days=${days}`).then((r) => live && setReport(r), (e) => live && setProblem(messageOf(e)));
    return () => void (live = false);
  }, [days]);
  const most = Math.max(1, ...(report?.sources.map((s) => s.visits) ?? []));

  return (
    <>
      <PageTitle title="Visitors" line="Your own team isn’t counted.">
        <div className="flex gap-2" role="group" aria-label="Period">
          {([7, 30] as const).map((d) => (
            <button key={d} type="button" aria-pressed={days === d} className={choice(days === d)} onClick={() => setDays(d)}>
              Last {d} days
            </button>
          ))}
        </div>
      </PageTitle>
      <Problem>{problem}</Problem>
      {!report && !problem && <p className="py-10 text-center text-ink-soft" role="status">Opening…</p>}
      {report && (
        <>
          <dl className="dh-big3">
            <Number label={["visit", "visits"]} value={report.visits} days={report.days} colour="var(--mint)" />
            <Number label={["saree looked at", "sarees looked at"]} value={report.views} days={report.days} colour="var(--sun)" />
            <Number label={["added to a bag", "added to a bag"]} value={report.bags} days={report.days} colour="var(--blush)" />
            <Number label={["order on the website", "orders on the website"]} value={report.orders} days={report.days} colour="var(--blue)" />
          </dl>
          <div className="dh-cols">
            <section className="dh-box">
              <div className="dh-hd">
                <h2 className="text-[1.45rem]">Visits each day</h2>
              </div>
              {report.visits.now ? <Daily days={report.daily.map((d) => ({ day: d.day, count: d.visits }))} words={["visit", "visits"]} /> : <p className="text-ink-soft">No visits in these days yet.</p>}
            </section>
            <section className="dh-box">
              <div className="dh-hd">
                <h2 className="text-[1.45rem]">Where they come from</h2>
              </div>
              {report.sources.length ? (
                <ul>
                  {report.sources.map((s) => (
                    <li key={s.from} className="dh-hb leading-snug">
                      <span>{s.from}</span>
                      <i aria-hidden style={{ "--v": `${(s.visits / most) * 100}%` } as React.CSSProperties} />
                      <span>{n(s.visits)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ink-soft">Nobody yet. Share the shop&rsquo;s link and this fills up by itself.</p>
              )}
            </section>
          </div>
          {report.sarees.length > 0 && (
            <section className="dh-box !mt-3.5">
              <div className="dh-hd">
                <h2 className="text-[1.45rem]">Most looked at</h2>
              </div>
              {report.sarees.map((s) => (
                <div key={s.slug} className="dh-low">
                  <Pic src={s.photo} />
                  <span>
                    {s.name}
                    <span className="mt-0.5 block font-normal text-ink-soft">
                      {n(s.views)} looked, {n(s.bags)} put it in the bag, {n(s.ordered)} ordered
                    </span>
                  </span>
                  <button type="button" className={textButton} onClick={() => go({ tab: "sarees", saree: s.slug })}>
                    Change<span className="sr-only"> {s.name}</span>
                  </button>
                </div>
              ))}
              <p className="mt-4 text-[0.95rem] text-ink-soft">Many looks but no orders? Try a clearer photo, more details or another price.</p>
            </section>
          )}
          <p className="mt-5 text-[0.95rem] text-ink-soft">
            What people search on Google is in{" "}
            <a className="text-navy-800 underline underline-offset-4" href="https://search.google.com/search-console?resource_id=sc-domain:shopsaaj.com" target="_blank" rel="noopener noreferrer">Google Search Console</a>, with SAAJ&rsquo;s Google account.
          </p>
        </>
      )}
    </>
  );
}

function Number({ label, value, days, colour }: { label: [string, string]; value: Pair; days: number; colour: string }) {
  const change = value.now - value.before;
  return (
    <div className="flex flex-col" style={{ "--b": colour } as React.CSSProperties}>
      <dd className="text-[2.7rem] leading-none font-extrabold tracking-tight">{n(value.now)}</dd>
      <dt className="order-last mt-1 leading-snug">
        {label[value.now === 1 ? 0 : 1]}
        <span className="block font-normal">{value.before === 0 ? "" : change === 0 ? `Same as the ${days} days before` : `${n(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than the ${days} days before`}</span>
      </dt>
    </div>
  );
}
