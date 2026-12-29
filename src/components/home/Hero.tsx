import { getImageProps } from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";

/**
 * First screen: the saree against SAAJ's own navy, with the words on the empty wall.
 * Phones and computers get different photographs, and each downloads only its own.
 */
export function Hero() {
  const shared = { alt: "Woman in a rani pink handloom saree with a gold border, seated against a navy wall", sizes: "100vw", priority: true } as const;
  const wide = getImageProps({ ...shared, src: "/site/hero-wide.webp", width: 1920, height: 1280 }).props;
  const tall = getImageProps({ ...shared, src: "/site/hero-tall.webp", width: 1200, height: 1800 }).props;

  return (
    <section className="relative isolate flex h-[clamp(24.5rem,calc(100svh-10.1rem),54rem)] bg-navy-800 text-white md:h-[clamp(34rem,calc(100svh-6.75rem),54rem)]" aria-labelledby="hero-heading">
      <picture>
        <source media="(min-width: 768px)" srcSet={wide.srcSet} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
        <img {...tall} fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover object-top md:object-[70%_35%]" />
      </picture>
      <div className="container-saaj flex flex-col justify-between pt-7 pb-5 md:justify-center md:py-0">
        <div className="md:max-w-[44rem]">
          <h1 id="hero-heading" className="text-[clamp(1.9rem,10.6vw,3rem)] leading-[1.02] !text-white md:text-[3.4rem] lg:text-[4rem] xl:text-[4.9rem]">
            Handloom sarees, <em className="block text-rose-200">chosen with love</em>
          </h1>
          <p className="mt-2.5 max-w-[19rem] text-base leading-snug text-white/90 md:mt-6 md:max-w-[19rem] md:text-xl lg:max-w-lg md:leading-relaxed">From {site.address} to your door, anywhere in India.</p>
        </div>
        {/* At the thumb on a phone, under the words on a computer. */}
        <Link href="/shop" className="btn-white min-h-13 text-[1.05rem] md:mt-9 md:min-h-14 md:self-start md:px-9 md:text-lg">
          Shop sarees
        </Link>
      </div>
    </section>
  );
}
