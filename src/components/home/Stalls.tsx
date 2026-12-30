"use client";

import Image from "next/image";
import { ReelClip } from "@/components/reels/ReelClip";
import { useReels } from "@/components/reels/ReelViewer";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { Motif } from "@/components/ui/Motif";
import { SmartLink } from "@/components/ui/SmartLink";
import { whatsappLink } from "@/lib/format";
import { dateRange, useSiteContent } from "@/lib/site-content";
import { useShownHome } from "./shown";

/** Captions such as "Day 2" and "Last day tomorrow" are filmed at the stall itself. The others mostly announce one. */
const AT_THE_STALL = /\b(days?|sale)\b/i;
/** A shopper going through the sarees at the Panjim stall. It opens the section for as long as it is on Instagram. */
const OUR_STALL = "DfUndIaINCL";
const order = (r: { code: string; title: string }) => (r.code === OUR_STALL ? 0 : AT_THE_STALL.test(r.title) ? 1 : 2);

/** The next stall first (an exhibition notice switched on for the home page, which leaves by itself after its last day), then the ones before it. */
export function Stalls() {
  const { stallsTitle, stalls } = useShownHome();
  const next = useSiteContent().notices.filter((n) => n.inHome);
  const { reels, open } = useReels();
  const clips = reels
    .filter((r) => r.tags.includes("exhibition") && r.video)
    .sort((a, b) => order(a) - order(b))
    .slice(0, 12);

  return (
    <section id="stalls" aria-labelledby="stalls-heading" className={`sj-stalls scroll-mt-16 min-[900px]:scroll-mt-28 ${clips.length ? "" : "sj-alone"}`}>
      {clips.length > 0 && (
        <button type="button" onClick={() => open(clips, 0)} aria-label="Watch the clips from our stalls">
          <ReelClip reel={clips[0]} sizes="(max-width: 899px) 100vw, 42vw" />
        </button>
      )}
      <div className="sj-txt">
        <Motif left />
        <h2 id="stalls-heading" className="h-section">
          {stallsTitle}
        </h2>
        {next.length === 0 && (
          <div className="sj-next">
            <span>The next stall goes up here first.</span>
            <a href={whatsappLink("Hello SAAJ! Please tell me when your next stall is.")} target="_blank" rel="noopener noreferrer" className="btn sj-btn bg-sun text-navy-950 hover:bg-white">
              Tell me when
            </a>
          </div>
        )}
        {next.map((n) => (
          <div key={n.id} className="sj-next !items-stretch">
            {n.photo && (
              <span className={`relative block w-28 shrink-0 self-start overflow-hidden rounded-md sm:w-36 ${n.isPoster ? "aspect-[4/5]" : "aspect-square"}`}>
                <Image src={n.photo} alt="" fill sizes="160px" className="object-cover" />
              </span>
            )}
            <div className="min-w-0 flex-1 basis-56">
              {dateRange(n) && <p className="text-sun">{dateRange(n)}</p>}
              <h3 className="mt-0.5 text-2xl !text-white">{n.title}</h3>
              {(n.place || n.timing) && <p className="mt-1.5">{[n.place, n.timing].filter(Boolean).join(", ")}</p>}
              {n.message && <p className="mt-1.5 text-base font-normal whitespace-pre-line text-white/85">{n.message}</p>}
              <div className="mt-4 flex flex-wrap gap-2.5">
                {n.buttonLabel && n.buttonLink && (
                  <SmartLink href={n.buttonLink} className="btn sj-btn bg-sun text-navy-950 hover:bg-white">
                    {n.buttonLabel}
                  </SmartLink>
                )}
                <a href={whatsappLink(`Hello SAAJ! I have a question about "${n.title}".`)} target="_blank" rel="noopener noreferrer" className="btn-outline-light sj-btn">
                  <WhatsAppIcon size={19} /> Ask us
                </a>
              </div>
            </div>
          </div>
        ))}
        {stalls.length > 0 && (
          <ul aria-label="Stalls before">
            {stalls.map((s, i) => (
              <li key={i}>
                <b>{s.town}</b>
                <span>{s.place}</span>
                <span>{s.days}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
