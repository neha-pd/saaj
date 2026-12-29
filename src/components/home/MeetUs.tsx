"use client";

import Image from "next/image";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SmartLink } from "@/components/ui/SmartLink";
import { dateRange, useSiteContent } from "@/lib/site-content";

/** Exhibitions the team switched on for the home page. Each leaves by itself after its last day. */
export function MeetUs() {
  const events = useSiteContent().notices.filter((n) => n.inHome);
  if (!events.length) return null;
  return (
    <section className="pb-14 md:pb-24" aria-labelledby="meet-heading">
      <div className="container-saaj">
        <SectionHeading id="meet-heading" accent="in person">
          Meet us
        </SectionHeading>
        <ul className={`mt-6 grid gap-4 md:mt-10 md:gap-5 ${events.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {events.map((n) => (
            <li key={n.id} className={`grid overflow-hidden rounded-2xl bg-navy-800 text-white ${n.photo ? "sm:grid-cols-[2fr_3fr]" : ""}`}>
              {n.photo && (
                <span className={`relative block ${n.isPoster ? "aspect-[4/5] self-start" : "aspect-[4/3] sm:aspect-auto sm:min-h-72"}`}>
                  <Image src={n.photo} alt="" fill sizes="(min-width: 640px) 40vw, 94vw" className="object-cover" />
                </span>
              )}
              <div className="flex flex-col items-start justify-center gap-2 p-6 md:p-10">
                <div className={`space-y-2 ${n.isPoster ? "max-sm:sr-only" : ""}`}>
                  {dateRange(n) && <p className="text-lg text-rose-200">{dateRange(n)}</p>}
                  <h3 className="text-[1.75rem] leading-tight !text-white md:text-4xl">{n.title}</h3>
                  {(n.place || n.timing) && <p className="text-lg leading-relaxed text-white/90">{[n.place, n.timing].filter(Boolean).join(", ")}</p>}
                  {n.message && <p className="max-w-lg leading-relaxed whitespace-pre-line text-white/80">{n.message}</p>}
                </div>
                {n.buttonLabel && n.buttonLink && (
                  <SmartLink href={n.buttonLink} className="btn-white mt-3">
                    {n.buttonLabel}
                  </SmartLink>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
