"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/shop-api";
import { Panel, Problem, choice } from "./ui";

type Pair = { now: number; before: number };
type Report = { days: number; visits: Pair; views: Pair; bags: Pair; orders: Pair; sources: { from: string; visits: number }[]; sarees: { slug: string; name: string; photo: string | null; views: number; bags: number; ordered: number }[] };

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
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Visitors</h1>
          <p className="mt-1 text-ink-soft">Your own team&rsquo;s visits aren&rsquo;t counted.</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Period">
          {([7, 30] as const).map((d) => (
            <button key={d} type="button" aria-pressed={days === d} className={choice(days === d)} onClick={() => setDays(d)}>
              Last {d} days
            </button>
          ))}
        </div>
      </div>
      <Problem>{problem}</Problem>
      {!report && !problem && <p className="py-10 text-center text-ink-soft" role="status">Opening…</p>}
      {report && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Number label="Visits" value={report.visits} days={report.days} />
            <Number label="Sarees looked at" value={report.views} days={report.days} />
            <Number label="Added to the bag" value={report.bags} days={report.days} />
            <Number label="Orders on the website" value={report.orders} days={report.days} />
          </dl>
          <Panel title="Where they come from">
            {report.sources.length ? (
              <ul className="space-y-3">
                {report.sources.map((s) => (
                  <li key={s.from}>
                    <p className="flex justify-between gap-3"><span>{s.from}</span><span className="tabular-nums">{n(s.visits)}</span></p>
                    <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-ivory-200"><span className="block h-full rounded-full bg-navy-800" style={{ width: `${(s.visits / most) * 100}%` }} /></span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-soft">Nobody yet. Share the shop&rsquo;s link and this fills up by itself.</p>
            )}
          </Panel>
          {report.sarees.length > 0 && (
            <Panel title="Most looked at sarees">
              <ul className="divide-y divide-sand-300/70">
                {report.sarees.map((s) => (
                  <li key={s.slug} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-ivory-200">{s.photo && <Image src={s.photo} alt="" fill sizes="56px" className="object-cover object-top" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-navy-800">{s.name}</span>
                      <span className="block text-[0.95rem] text-ink-soft">{n(s.views)} looked, {n(s.bags)} added to the bag, {n(s.ordered)} ordered</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-ink-soft">Many looks but no orders? Try a clearer photo, more details or another price.</p>
            </Panel>
          )}
          <p className="text-sm text-ink-soft">
            What people search on Google is in{" "}
            <a className="text-navy-800 underline underline-offset-4" href="https://search.google.com/search-console?resource_id=sc-domain:shopsaaj.com" target="_blank" rel="noopener noreferrer">Google Search Console</a>, with SAAJ&rsquo;s Google account.
          </p>
        </>
      )}
    </div>
  );
}

function Number({ label, value, days }: { label: string; value: Pair; days: number }) {
  const change = value.now - value.before;
  return (
    <div className="flex flex-col rounded-2xl border border-sand-300 bg-white p-4">
      <dt className="text-[0.95rem] text-ink-soft">{label}</dt>
      <dd className="mt-1 text-3xl font-medium text-navy-800 tabular-nums">{n(value.now)}</dd>
      <dd className="mt-auto pt-1 text-sm text-ink-soft">{value.before === 0 ? "\u00a0" : change === 0 ? `Same as the ${days} days before` : `${n(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than the ${days} days before`}</dd>
    </div>
  );
}
