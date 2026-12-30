"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, getProduct, relatedProducts } from "@/lib/products";
import { site } from "@/lib/site";
import { CameraIcon, ChevronDownIcon, InstagramIcon, ShareIcon, TruckIcon } from "@/components/ui/Icons";
import { SeeItOnYou } from "@/components/tryon/SeeItOnYou";
import { whatsappLink } from "@/lib/format";
import { SHOP_ON } from "@/lib/shop-api";
import { count } from "@/lib/visits";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";
import { Availability, PriceLine, isSoldOut } from "./ProductBits";
import { ProductCard } from "./ProductCard";
import { ProductGallery } from "./ProductGallery";
import { ProductPurchase } from "./ProductPurchase";

/** The phone's own share sheet (WhatsApp, Messages…), or a WhatsApp message where there isn't one. */
async function share(name: string) {
  const url = window.location.href.split("?")[0];
  const text = `What do you think of this saree? ${name}`;
  if (navigator.share) await navigator.share({ title: name, text, url }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener,noreferrer");
}

/** Everything on a saree's page. Shows the built copy first, then the live details. */
export function ProductView({ slug }: { slug: string }) {
  const { products, status, offers } = useCatalogue();
  const product = getProduct(slug, products);
  const onSite = Boolean(product) && status === "live";
  useEffect(() => {
    if (onSite) count("view", slug);
  }, [onSite, slug]);

  if (!product) {
    return (
      <div className="container-saaj grid min-h-[50vh] place-items-center py-20 text-center">
        {status === "loading" ? (
          <p className="text-ink-soft" role="status">
            Opening this saree…
          </p>
        ) : (
          <div>
            <h1 className="text-4xl">This saree isn&rsquo;t available any more</h1>
            <p className="mt-4 text-ink-soft">It may have found its home. There are others waiting for you.</p>
            <Link href="/shop" className="btn-primary mt-8">
              See all sarees
            </Link>
          </div>
        )}
      </div>
    );
  }

  const related = relatedProducts(product, 4, products);
  const primaryCollection = collections.find((c) => c.slug === product.collections[0]);
  const specs = [
    { label: "Fabric", value: product.fabric },
    { label: "Weave", value: product.weave },
    { label: "Length", value: product.length },
    { label: "Blouse piece", value: product.blousePiece },
  ];
  // "fabric, weave and length": one line to ask, instead of a row of blanks.
  const unknown = specs.filter((s) => !s.value).map((s) => s.label.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1");

  const details = [
    {
      title: "Care",
      body: <p>{product.care ?? "We share care guidance for this saree with your order."}</p>,
    },
    {
      title: "Delivery and returns",
      body: (
        <>
          <p>We ship across India and share the delivery time when we confirm your order. Orders are prepaid, and all sales are final.</p>
          <Link href="/shipping-returns" className="link mt-3 inline-block">
            Shipping and returns
          </Link>
        </>
      ),
    },
  ];

  return (
    <>
      <div className="container-saaj pb-14 md:pb-24 lg:grid lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:pt-8">
        <ProductGallery key={product.slug} images={product.images} name={product.name} />

        <div className="pt-6 lg:sticky lg:top-28 lg:self-start lg:pt-2">
          <nav aria-label="Breadcrumb" className="text-sm text-ink-soft">
            <Link href="/shop" className="hover:text-navy-800">
              Sarees
            </Link>
            {primaryCollection && (
              <>
                <span aria-hidden> / </span>
                <Link href={`/collections/${primaryCollection.slug}`} className="hover:text-navy-800">
                  {primaryCollection.name}
                </Link>
              </>
            )}
          </nav>
          <h1 className="mt-2 text-[2rem] leading-[1.08] md:text-[2.75rem]">{product.name}</h1>
          {site.showPlaceholderNotes && product.nameIsPlaceholder && <Placeholder>Working title: replace with SAAJ&rsquo;s product name</Placeholder>}
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-[1.75rem] leading-tight text-ink">
              <PriceLine product={product} large />
            </p>
            <Availability product={product} />
          </div>
          {product.price != null && !isSoldOut(product) && offers.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {offers.map((o) => (
                <li key={o.code} className="flex items-center gap-2 rounded-full border border-dashed border-rose-600 py-1.5 pr-1.5 pl-4">
                  {o.title}
                  <span className="rounded-full bg-rose-50 px-3 py-1 font-medium text-rose-700 select-all">{o.code}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6">
            <ProductPurchase product={product} bar />
          </div>

          {SHOP_ON && (
            <div className="mt-4">
              <SeeItOnYou product={product} />
            </div>
          )}

          <ul className="mt-4 grid grid-cols-3 gap-2 text-center text-[0.95rem] leading-snug text-navy-800">
            <li className="grid justify-items-center gap-1.5 rounded-2xl bg-ivory-100 px-2 py-4">
              <TruckIcon size={26} /> Ships across India
            </li>
            <li>
              <a href={whatsappLink(`Hello SAAJ! Can you show me the ${product.name} on a video call?`)} target="_blank" rel="noopener noreferrer" className="grid h-full justify-items-center gap-1.5 rounded-2xl bg-ivory-100 px-2 py-4 transition-colors hover:bg-rose-50">
                <CameraIcon size={26} /> See it on a video call
              </a>
            </li>
            <li>
              <button type="button" onClick={() => void share(product.name)} className="grid h-full w-full justify-items-center gap-1.5 rounded-2xl bg-ivory-100 px-2 py-4 transition-colors hover:bg-rose-50">
                <ShareIcon size={26} /> Ask your family
              </button>
            </li>
          </ul>

          {product.description && <p className="mt-8 leading-[1.7] text-ink">{product.description}</p>}
          <dl className="mt-6 border-t border-sand-300">
            {[...(product.colours.length ? [{ label: "Colour", value: product.colours.map((c) => c.name).join(", ") }] : []), ...specs.filter((s) => s.value)].map((s) => (
              <div key={s.label} className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-sand-300 py-3.5">
                <dt className="text-ink-soft">{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
            {specs.some((s) => !s.value) && (
              <div className="border-b border-sand-300 py-3.5">
                <a href={whatsappLink(`Hello SAAJ! Can you tell me the ${unknown} of the ${product.name}?`)} target="_blank" rel="noopener noreferrer" className="link">
                  Ask about {unknown}
                </a>
              </div>
            )}
          </dl>
          {details.map((d) => (
            <details key={d.title} className="group border-b border-sand-300">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-lg text-navy-800 [&::-webkit-details-marker]:hidden">
                {d.title}
                <ChevronDownIcon size={20} className="transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <div className="pb-5 leading-relaxed text-ink-soft">{d.body}</div>
            </details>
          ))}
          {product.instagramUrl && (
            <a href={product.instagramUrl} target="_blank" rel="noopener noreferrer" className="link mt-6 inline-flex items-center gap-2">
              <InstagramIcon size={20} /> See it on Instagram
            </a>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="bg-rose-50 py-14 md:py-24" aria-labelledby="related-heading">
          <div className="container-saaj">
            <SectionHeading id="related-heading" accent="sarees" link={{ href: "/shop", label: "See all" }}>
              More
            </SectionHeading>
            <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-10 md:gap-x-5 lg:grid-cols-4">
              {related.map((p) => (
                <li key={p.slug}>
                  <ProductCard product={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
