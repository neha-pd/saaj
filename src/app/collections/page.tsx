import type { Metadata } from "next";
import Link from "next/link";
import { SareeCount } from "@/components/shop/SareeCount";
import { PageHeader } from "@/components/ui/PageHeader";
import { SitePicture } from "@/components/ui/SitePicture";
import { collections } from "@/lib/products";

export const metadata: Metadata = {
  title: "Saree collections",
  description: "SAAJ saree collections: new arrivals, festive, zari and buti, embroidered and everyday.",
  alternates: { canonical: "/collections" },
};

export default function CollectionsPage() {
  return (
    <>
      <PageHeader
        title={
          <>
            Saree <em className="text-rose-600">collections</em>
          </>
        }
      />
      <ul className="container-saaj grid grid-cols-2 gap-x-3 gap-y-8 pb-16 md:gap-x-5 md:gap-y-12 md:pb-24 lg:grid-cols-6">
        {collections.map((c, i) => (
          // The first two are wide on a computer, the other three share the next row.
          <li key={c.slug} className={i === 0 ? "col-span-2 lg:col-span-3" : i === 1 ? "col-span-2 lg:col-span-3" : i === 4 ? "col-span-2 lg:col-span-2" : "lg:col-span-2"}>
            <Link href={`/shop?collection=${c.slug}`} className="group block">
              <span className={`relative block overflow-hidden rounded-2xl bg-ivory-200 ${i < 2 || i === 4 ? "aspect-[4/3]" : "aspect-[3/4]"} lg:aspect-[4/3] ${i > 1 ? "lg:aspect-[3/4]" : ""}`}>
                <SitePicture slot={c.slug} alt={c.image.alt} priority={i < 2} sizes={i < 2 ? "(min-width: 1024px) 47vw, 94vw" : "(min-width: 1024px) 31vw, 94vw"} className="object-cover transition-transform duration-500 ease-[var(--ease-silk)] group-hover:scale-[1.02]" style={{ objectPosition: c.image.height > c.image.width ? "50% 6%" : "75% 30%" }} />
              </span>
              <span className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-display text-[1.4rem] leading-tight text-navy-800 transition-colors group-hover:text-rose-600 md:text-[1.75rem]">{c.name}</span>
                <span className="text-ink-soft">
                  <SareeCount collection={c.slug} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
