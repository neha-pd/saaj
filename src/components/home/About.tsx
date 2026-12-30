"use client";

import Image from "next/image";
import Link from "next/link";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { whatsappLink } from "@/lib/format";
import { HOME } from "@/lib/home-content";
import { useShownHome } from "./shown";

export function About() {
  const { aboutTitle, aboutText, aboutPhoto } = useShownHome();
  return (
    <section id="about" aria-labelledby="about-heading" className="sj-sneha scroll-mt-16 min-[900px]:scroll-mt-28">
      <div className="sj-txt">
        <h2 id="about-heading" className="h-section">
          {aboutTitle}
        </h2>
        <p className="whitespace-pre-line">{aboutText}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href={whatsappLink("Hello SAAJ! Can you help me choose a saree?")} target="_blank" rel="noopener noreferrer" className="btn-primary">
            <WhatsAppIcon size={20} /> Ask on WhatsApp
          </a>
          <Link href="/our-story" className="link min-h-11 content-center text-lg">
            Our story
          </Link>
        </div>
      </div>
      <div className="sj-pic">
        <Image src={aboutPhoto} alt={aboutPhoto === HOME.aboutPhoto ? "Hands folding the pleats of a navy saree" : ""} fill sizes="(max-width: 899px) 100vw, 42vw" />
      </div>
    </section>
  );
}
