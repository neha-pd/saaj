"use client";

import Image from "next/image";
import Link from "next/link";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { familiesOf, familyOf } from "@/lib/colours";
import { useCatalogue } from "@/lib/live-catalogue";

/** Close-ups of the cloth. A colour without one shows the saree's own photo. */
const CLOTH: Record<string, string> = { navy: "/site/c-navy.webp", "rani pink": "/site/c-rani-pink.webp", "peacock blue": "/site/c-peacock-blue.webp", lilac: "/site/c-lilac.webp" };

/** One tile per colour that is in the shop now, with the newest saree of that colour. */
export function ShopByColour() {
  const { products } = useCatalogue();
  const newest = [...products].sort((a, b) => a.listedOrder - b.listedOrder);
  const colours = familiesOf(products, "main").flatMap(({ name }) => {
    const saree = newest.find((p) => p.colours[0] && familyOf(p.colours[0]) === name);
    const photo = saree && (CLOTH[saree.colours[0].name.toLowerCase()] ?? saree.images[0]?.src);
    return photo ? [{ name, photo }] : [];
  });
  if (!colours.length) return null;

  return (
    <section className="py-14 md:py-24" aria-labelledby="colour-heading">
      <div className="container-saaj">
        <SectionHeading id="colour-heading" accent="colour" link={{ href: "/shop", label: "See all sarees" }}>
          Shop by
        </SectionHeading>
        <ul className="mt-6 grid grid-cols-2 gap-3 md:mt-10 md:grid-cols-4 md:gap-5">
          {colours.slice(0, 8).map(({ name, photo }) => (
            <li key={name}>
              <Link href={`/shop?colour=${encodeURIComponent(name)}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-ivory-200">
                <Image src={photo} alt="" fill sizes="(min-width: 768px) 24vw, 46vw" className="object-cover transition-transform duration-500 ease-[var(--ease-silk)] group-hover:scale-[1.03]" />
                <span className="pill absolute inset-x-2.5 bottom-2.5 md:inset-x-4 md:bottom-4">{name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
