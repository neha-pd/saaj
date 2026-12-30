"use client";

import Image from "next/image";
import Link from "next/link";
import { fabricLink, fabricsOf } from "@/components/home/shown";
import { Price, ProductLink } from "@/components/product/ProductBits";
import { CLOTH } from "@/components/shop/ColourPicker";
import { colourPath, familiesOf } from "@/lib/colours";
import { priceBands } from "@/lib/home-content";
import { useCatalogue } from "@/lib/live-catalogue";
import { useHome } from "@/lib/site-content";

/** Opens under "Sarees" on computers: fabrics, colours, prices and the newest saree. */
export function ShopPanel({ id, onGo }: { id: string; onGo: () => void }) {
  const { products } = useCatalogue();
  const home = useHome();
  const fabrics = fabricsOf(products, home).slice(0, 7);
  const colours = familiesOf(products, "main").slice(0, 9);
  const newest = [...products].filter((p) => p.left !== 0 && p.images[0]).sort((a, b) => a.listedOrder - b.listedOrder)[0];
  const picture = newest && (newest.images[1] ?? newest.images[0]);
  const heading = "!text-ink-soft";

  return (
    <div id={id} className="sj-mega">
      <div className="sj-li">
        <h2 className={`${heading} mb-3 text-base font-semibold [font-stretch:100%] tracking-normal`}>Fabric</h2>
        {fabrics.map((f) => (
          <Link key={f.name} href={fabricLink(f.name)} onClick={onGo}>
            {f.name}
          </Link>
        ))}
        <Link href="/shop" onClick={onGo}>
          All sarees
        </Link>
      </div>
      <div>
        <h2 className={`${heading} mb-3 text-base font-semibold [font-stretch:100%] tracking-normal`}>Colour</h2>
        <div className="sj-sws">
          {colours.map(({ name }) => (
            <Link key={name} href={`/sarees/${colourPath(name)}`} onClick={onGo} className="sj-dot">
              <Swatch src={CLOTH[name]} />
              {name}
            </Link>
          ))}
        </div>
      </div>
      <div className="sj-li">
        <h2 className={`${heading} mb-3 text-base font-semibold [font-stretch:100%] tracking-normal`}>Price</h2>
        {priceBands(home).map((b) => (
          <Link key={b.id} href={`/shop?price=${b.id}`} onClick={onGo}>
            {b.label}
          </Link>
        ))}
        <Link href="/collections" onClick={onGo}>
          Collections
        </Link>
      </div>
      {newest && picture && (
        <ProductLink slug={newest.slug} onClick={onGo} className="sj-feat">
          <Image src={picture.src} alt="" fill sizes="30vw" />
          <span>
            {newest.name}, <Price product={newest} />
          </span>
        </ProductLink>
      )}
    </div>
  );
}

/** A round twist of cloth. The smallest saved copy is plenty for it. */
export const Swatch = ({ src }: { src: string }) => <i aria-hidden style={{ "--t": `url(${src.replace(/\.webp$/, "-480.webp")})` } as React.CSSProperties} />;
