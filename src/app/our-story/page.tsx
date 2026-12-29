import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";

export const metadata: Metadata = {
  title: "Our Story",
  description: `The philosophy behind ${site.fullName} — ${site.bioLine}.`,
  alternates: { canonical: "/our-story" },
};

const beliefs = [
  { title: "Rooted in the loom", text: "A saree should carry the hand that made it: the slight life in the weave, the depth of a border built thread by thread." },
  { title: "Chosen one by one", text: "Every piece is picked for its colour, its drape and its character. If we wouldn't treasure it ourselves, it doesn't come to you." },
  { title: "Personal, always", text: "We talk to you about every order on WhatsApp, so you can ask, see more photos and choose with confidence." },
];

export default function OurStoryPage() {
  return (
    <>
      <PageHeader
        title={
          <>
            The warmth of handloom, <em className="text-rose-600">the grace of you</em>
          </>
        }
      />
      <section className="container-saaj grid gap-8 pb-14 md:pb-24 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-ivory-200 lg:aspect-[5/6] lg:max-h-[42rem]">
          <Image src="/site/p-lilac.webp" alt="Woman in a lilac embroidered saree on a veranda" fill priority sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover object-top" />
        </div>
        <div className="prose-saaj text-[1.05rem] md:text-lg">
          <Placeholder>Confirm the meaning of “SAAJ” and the brand&rsquo;s founding story</Placeholder>
          <p>
            {site.name} began with a simple love: for the way a handloom saree falls, for the glint of zari at its border, and for the women who wear them with quiet confidence.
          </p>
          <p>Today we share our sarees across India from {site.address}. You&rsquo;ll often find us at exhibitions too, where nothing makes us happier than watching someone find the one.</p>
          <Placeholder>Add founder name, photo &amp; personal note</Placeholder>
          <Link href="/shop" className="btn-primary mt-4 no-underline">
            Shop sarees
          </Link>
        </div>
      </section>

      <section className="bg-rose-50 py-14 md:py-24" aria-labelledby="beliefs-heading">
        <div className="container-saaj">
          <SectionHeading id="beliefs-heading" accent="believe">
            What we
          </SectionHeading>
          <ul className="mt-4 md:mt-10 md:grid md:grid-cols-3 md:gap-10">
            {beliefs.map((b) => (
              <li key={b.title} className="border-b border-navy-800/10 py-5 last:border-0 md:border-0 md:py-0">
                <h3 className="text-[1.4rem] md:text-[1.6rem]">{b.title}</h3>
                <p className="mt-2 leading-relaxed text-ink-soft">{b.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-saaj grid gap-8 py-14 md:py-24 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="lg:order-last">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-ivory-200 lg:aspect-[5/6] lg:max-h-[38rem]">
            <Image src="/ig/embroidered-stack.jpg" alt="Hand-embroidered fabrics from SAAJ" fill sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover" />
          </div>
        </div>
        <div>
          <SectionHeading accent="matters">Why the weave</SectionHeading>
          <div className="prose-saaj mt-4 text-[1.05rem] md:text-lg">
            <p>Handloom weaving is among India&rsquo;s oldest living crafts. Each region has its own motifs, borders and techniques, passed on in weaving families.</p>
            <p>Every handloom saree bought helps keep those looms working.</p>
            <Placeholder>Add details of the weaving clusters / artisans SAAJ works with</Placeholder>
            <Link href="/handloom-craft" className="link">
              See how a handloom saree is made
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
