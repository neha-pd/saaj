import type { Metadata } from "next";
import Link from "next/link";
import { SareeCount } from "@/components/shop/SareeCount";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { SitePicture } from "@/components/ui/SitePicture";
import { collections } from "@/lib/products";

export const metadata: Metadata = {
  title: "Saree collections",
  description: "SAAJ saree collections: new arrivals, festive, zari and buti, embroidered and everyday.",
  alternates: { canonical: "/collections" },
};

export default function CollectionsPage() {
  const name = "mt-3 block font-display text-[1.4rem] leading-tight text-navy-800 transition-colors group-hover:text-rose-600 md:text-[1.75rem]";
  return (
    <>
      <PageHeader title="Collections" />
      <ul className="container-saaj grid grid-cols-2 gap-x-2.5 gap-y-8 pb-[clamp(70px,9vw,120px)] md:gap-x-5 md:gap-y-12 lg:grid-cols-3">
        {collections.map((c, i) => (
          <li key={c.slug}>
            <Link href={`/collections/${c.slug}`} className="group block">
              <span className="relative block aspect-[4/5] overflow-hidden rounded-lg bg-ivory-200">
                <SitePicture slot={c.slug} priority={i < 2} sizes="(min-width: 1024px) 32vw, 48vw" className="object-cover object-top transition-transform duration-700 ease-[var(--ease-silk)] group-hover:scale-[1.03]" />
              </span>
              <span className={name}>{c.name}</span>
              <span className="text-ink-soft">
                <SareeCount collection={c.slug} />
              </span>
            </Link>
          </li>
        ))}
        <li>
          <Link href="/shop" className="group block">
            <span className="grid aspect-[4/5] place-content-center rounded-lg bg-rose-600 text-white transition-colors group-hover:bg-navy-800">
              <ArrowRightIcon size={44} />
            </span>
            <span className={name}>All sarees</span>
          </Link>
        </li>
      </ul>
    </>
  );
}
