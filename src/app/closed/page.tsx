import type { Metadata } from "next";
import Image from "next/image";
import { Roundel } from "@/components/ui/Logo";
import { whatsappLink } from "@/lib/format";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "We’ll be back soon", robots: { index: false } };

/**
 * What visitors see while the shop is closed (server/src/closed.ts). The server sends this page without its scripts, at whatever
 * address the visitor asked for, and writes the team's own message and time into the two marks.
 */
export default function Closed() {
  return (
    <div className="relative isolate grid min-h-dvh overflow-hidden bg-navy-900 text-white max-[899px]:-mb-[calc(4rem+env(safe-area-inset-bottom))]">
      <Image src="/site/h-line.webp" alt="" fill priority sizes="100vw" className="-z-10 object-cover object-[62%_50%]" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(8_20_37/0.95),rgb(8_20_37/0.8)_45%,rgb(8_20_37/0.25))] min-[900px]:bg-[linear-gradient(90deg,rgb(8_20_37/0.93),rgb(8_20_37/0.78)_42%,rgb(8_20_37/0.1)_85%)]" />
      <div className="flex max-w-[46rem] flex-col justify-end gap-5 px-(--pad) py-[clamp(28px,6vw,80px)] min-[900px]:justify-center">
        <p className="flex items-center gap-3">
          <Roundel className="size-14" />
          <b className="font-display text-[2rem] leading-none font-normal tracking-[0.09em] text-sun">SAAJ</b>
        </p>
        <h1 className="mt-4 text-[clamp(2.6rem,7vw,5.2rem)] leading-[1.04] text-white">We&rsquo;ll be back soon</h1>
        <p data-closed="message" className="max-w-[36ch] text-[1.35rem] leading-snug whitespace-pre-line">We&rsquo;re making some changes to the shop. Please come back soon.</p>
        <p data-closed="when" className="text-[1.2rem] leading-snug font-semibold text-gold-300">We open again soon.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <a href={whatsappLink("Hello SAAJ!")} className="btn-whatsapp">Write to us on WhatsApp</a>
          <a href={site.instagram.url} className="btn border-[1.5px] border-white text-white hover:bg-white hover:text-navy-900">See us on Instagram</a>
        </div>
        <p className="text-white/85">Already ordered? The link to your order still works.</p>
      </div>
    </div>
  );
}
