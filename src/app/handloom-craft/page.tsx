import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";

export const metadata: Metadata = {
  title: "How a handloom saree is made",
  description: "Understand the artistry of the handloom saree — warp and weft, zari borders, butis and the pallu.",
  alternates: { canonical: "/handloom-craft" },
};

// General handloom knowledge — no claims about where SAAJ's sarees are made.
const glossary = [
  {
    term: "Warp & weft",
    text: "The lengthwise warp threads are stretched on the loom; the weaver passes the weft across them, one pick at a time. On a handloom, every pass is powered by hand and foot.",
  },
  {
    term: "Zari",
    text: "Metallic thread woven into borders and motifs to give a saree its gleam, traditionally gold or silver-toned.",
  },
  {
    term: "Buti",
    text: "Small motifs scattered across the body of the saree: florals, dots or stars.",
  },
  {
    term: "Pallu",
    text: "The decorative end of the saree that falls over the shoulder. Often the most elaborate part of the weave.",
  },
  {
    term: "Border",
    text: "The edge that frames the drape. Contrast and zari borders define a saree's character as much as its colour.",
  },
  {
    term: "Hand embroidery",
    text: "Thread-work added by hand after weaving: florals, vines and sequins, each one slightly different.",
  },
];

const steps = [
  { title: "Yarn and dye", text: "Yarn is prepared and dyed, setting the colours of the finished saree." },
  { title: "Setting the loom", text: "Thousands of warp threads are set by hand, often a full day's work before weaving can begin." },
  { title: "Weaving", text: "Pick by pick, the body, border and pallu take shape. One saree can take days or weeks." },
  { title: "Finishing", text: "Ends are knotted or tasselled, and the saree is checked, folded and readied for you." },
];

export default function CraftPage() {
  return (
    <>
      <PageHeader
        title={
          <>
            How a handloom saree <em className="text-rose-600">is made</em>
          </>
        }
        intro="It is made at the speed of human hands. Here is what goes into one."
      />
      <section className="container-saaj grid gap-8 pb-14 md:pb-24 lg:grid-cols-2 lg:gap-16">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-ivory-200 lg:aspect-auto lg:min-h-[36rem]">
          <Image src="/site/c-peacock-blue.webp" alt="Peacock blue silk with silver butis and a silver zari border" fill priority sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover" />
        </div>
        <ol className="lg:self-center">
          {steps.map((s) => (
            <li key={s.title} className="border-b border-sand-300 py-5 first:pt-0 md:py-6">
              <h2 className="text-[1.4rem] md:text-[1.75rem]">{s.title}</h2>
              <p className="mt-2 max-w-lg leading-relaxed text-ink-soft md:text-lg">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-rose-50 py-14 md:py-24" aria-labelledby="words-heading">
        <div className="container-saaj">
          <SectionHeading id="words-heading" accent="words">
            Saree
          </SectionHeading>
          <dl className="mt-4 md:mt-10 md:grid md:grid-cols-2 md:gap-x-14 lg:grid-cols-3">
            {glossary.map((g) => (
              <div key={g.term} className="border-b border-navy-800/10 py-5">
                <dt className="font-display text-[1.4rem] text-navy-800">{g.term}</dt>
                <dd className="mt-1.5 leading-relaxed text-ink-soft">{g.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="container-saaj grid gap-8 py-14 md:py-24 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-ivory-200 lg:aspect-[5/4]">
          <Image src="/site/c-lilac.webp" alt="Lilac cloth covered in tonal embroidery" fill sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover" />
        </div>
        <div>
          <SectionHeading accent="handloom">Caring for</SectionHeading>
          <div className="prose-saaj mt-4 md:text-lg">
            <p>Store sarees folded in soft cotton or muslin, refold them now and then so creases don&rsquo;t set, and keep zari away from moisture and perfume.</p>
            <p>The right care depends on the fabric, so we share it with each order.</p>
            <Placeholder>Add SAAJ&rsquo;s verified care guide per fabric</Placeholder>
            <Link href="/shop" className="btn-primary mt-3">
              Shop sarees
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
