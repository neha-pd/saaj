"use client";

import Image from "next/image";
import Link from "next/link";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections } from "@/lib/products";
import { PICTURES, useSiteContent } from "@/lib/site-content";

/** Opens under "Shop" on computers: colours, collections and two pictures. */
export function ShopPanel({ onGo }: { onGo: () => void }) {
  const { products } = useCatalogue();
  const { pictures } = useSiteContent();
  const colours = [...new Map(products.flatMap((p) => (p.colours[0] ? [[p.colours[0].name, p.colours[0].hex] as const] : [])))];
  const line = "flex min-h-11 items-center gap-3 text-lg text-navy-800 transition-colors hover:text-rose-600";
  return (
    <div className="container-saaj grid grid-cols-[1fr_1fr_2.4fr] gap-10 py-9">
      <div>
        <p className="mb-2 text-ink-soft">By colour</p>
        <ul>
          {colours.slice(0, 7).map(([name, hex]) => (
            <li key={name}>
              <Link href={`/shop?colour=${encodeURIComponent(name)}`} onClick={onGo} className={line}>
                <span aria-hidden className="size-5 rounded-full ring-1 ring-navy-800/15" style={{ backgroundColor: hex }} />
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-2 text-ink-soft">By collection</p>
        <ul>
          {collections.map((c) => (
            <li key={c.slug}>
              <Link href={`/shop?collection=${c.slug}`} onClick={onGo} className={line}>
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {(["festive-edit", "everyday-elegance"] as const).map((slug) => (
          <Link key={slug} href={`/shop?collection=${slug}`} onClick={onGo} className="group relative block min-h-60 overflow-hidden rounded-2xl bg-ivory-200">
            <Image src={pictures[slug] ?? PICTURES[slug]} alt="" fill sizes="26vw" className="object-cover object-[78%_40%] transition-transform duration-500 ease-[var(--ease-silk)] group-hover:scale-[1.03]" />
            <span className="pill absolute bottom-3 left-3 !px-5">{collections.find((c) => c.slug === slug)?.name}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
