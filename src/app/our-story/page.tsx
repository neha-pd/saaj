import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";

export const metadata: Metadata = {
  title: "Our Story",
  description: `About ${site.fullName}. ${site.bioLine}.`,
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
        title="The warmth of handloom, the grace of you"
      />
      <section className="container-saaj grid gap-8 pb-14 md:pb-24 lg:grid-cols-2 lg:items-center lg:gap-[clamp(40px,6vw,96px)]">
        <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-ivory-200 lg:aspect-[5/6] lg:max-h-[42rem]">
          <Image src="/site/s-folded.webp" alt="Folded handloom sarees on a carved wooden bench" fill priority sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover" />
        </div>
        <div className="prose-saaj text-lg md:text-xl">
          <Placeholder>Confirm the meaning of “SAAJ” and the brand&rsquo;s founding story</Placeholder>
          <p>
            {site.name} began with a simple love: for the way a handloom saree falls, for the glint of zari at its border, and for the women who wear them with quiet confidence.
          </p>
          <p>Today Sneha Desai runs {site.name} from {site.address}, and the sarees travel all over India. You&rsquo;ll often find us at exhibitions too, where nothing makes us happier than watching someone find the one.</p>
          <Placeholder>Add founder name, photo &amp; personal note</Placeholder>
          <Link href="/shop" className="btn-primary mt-4 no-underline">
            Shop sarees
          </Link>
        </div>
      </section>

      <section className="bg-blush py-14 md:py-24" aria-labelledby="beliefs-heading">
        <div className="container-saaj">
          <SectionHeading id="beliefs-heading">What we believe</SectionHeading>
          <ul className="mt-4 md:mt-10 md:grid md:grid-cols-3 md:gap-10">
            {beliefs.map((b) => (
              <li key={b.title} className="border-b border-navy-800/10 py-5 last:border-0 md:border-0 md:py-0">
                <h3 className="text-[1.5rem] md:text-[1.75rem]">{b.title}</h3>
                <p className="mt-2 text-lg leading-relaxed">{b.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-saaj grid gap-8 py-14 md:py-24 lg:grid-cols-2 lg:items-center lg:gap-[clamp(40px,6vw,96px)]">
        <div className="lg:order-last">
          <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-ivory-200 lg:aspect-[5/6] lg:max-h-[38rem]">
            <Image src="/site/s-garbh-pallu.webp" alt="Lavender blue handloom saree open to show its woven border" fill sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover" />
          </div>
        </div>
        <div>
          <SectionHeading>Why the weave matters</SectionHeading>
          <div className="prose-saaj mt-4 text-lg md:text-xl">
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
