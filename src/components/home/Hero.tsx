"use client";

import { getImageProps } from "next/image";
import { SmartLink } from "@/components/ui/SmartLink";
import { useSiteContent, withDefaults } from "@/lib/site-content";

/**
 * First screen: a saree photo with the words on its empty wall. Phones and computers get
 * different photographs, and each downloads only its own. The team changes the photos and words
 * in the dashboard; the data-hero marks are where the server writes them in (server/src/pages.ts).
 */
export function Hero() {
  const set = useSiteContent().hero;
  const hero = withDefaults(set);
  const shared = { alt: set.photoPhone ? "" : "Woman in a rani pink handloom saree with a gold border, seated against a navy wall", sizes: "100vw", priority: true } as const;
  const wide = getImageProps({ ...shared, src: hero.photoComputer, width: 1920, height: 1280 }).props;
  const tall = getImageProps({ ...shared, src: hero.photoPhone, width: 1200, height: 1800 }).props;

  return (
    <section
      data-hero="section"
      data-words={hero.words}
      className="group/hero relative isolate flex h-[clamp(24.5rem,calc(100svh-10.1rem),54rem)] bg-navy-800 data-[words=dark]:bg-ivory-200 md:h-[clamp(34rem,calc(100svh-6.75rem),54rem)]"
      aria-labelledby="hero-heading"
    >
      <picture>
        <source data-hero="computer" media="(min-width: 768px)" srcSet={wide.srcSet} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
        <img data-hero="phone" {...tall} fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover object-top md:object-[70%_35%]" />
      </picture>
      <div className="container-saaj flex flex-col justify-between pt-7 pb-5 md:justify-center md:py-0">
        <div className="md:max-w-[44rem]">
          <h1 id="hero-heading" className="text-[clamp(1.9rem,10.6vw,3rem)] leading-[1.02] !text-white group-data-[words=dark]/hero:!text-navy-800 md:text-[3.4rem] lg:text-[4rem] xl:text-[4.9rem]">
            <span data-hero="title">{hero.title}</span>{" "}
            <em data-hero="accent" className="block text-rose-200 group-data-[words=dark]/hero:text-rose-600">
              {hero.accent}
            </em>
          </h1>
          <p data-hero="text" className="mt-2.5 max-w-[19rem] text-base leading-snug text-white group-data-[words=dark]/hero:text-ink md:mt-6 md:max-w-[19rem] md:text-xl md:leading-relaxed lg:max-w-lg">
            {hero.text}
          </p>
        </div>
        {/* At the thumb on a phone, under the words on a computer. */}
        <SmartLink
          data-hero="button"
          href={hero.buttonLink}
          className="btn-white min-h-13 text-[1.05rem] group-data-[words=dark]/hero:bg-rose-600 group-data-[words=dark]/hero:text-white md:mt-9 md:min-h-14 md:self-start md:px-9 md:text-lg"
        >
          {hero.button}
        </SmartLink>
      </div>
    </section>
  );
}
