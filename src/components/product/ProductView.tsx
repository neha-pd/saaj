"use client";

import Link from "next/link";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, getProduct, relatedProducts } from "@/lib/products";
import { site } from "@/lib/site";
import { ChevronDownIcon, InstagramIcon } from "@/components/ui/Icons";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";
import { Availability, Price } from "./ProductBits";
import { ProductCard } from "./ProductCard";
import { ProductGallery } from "./ProductGallery";
import { ProductPurchase } from "./ProductPurchase";

/** Everything on a saree's page. Shows the built copy first, then the live details. */
export function ProductView({ slug }: { slug: string }) {
  const { products, status } = useCatalogue();
  const product = getProduct(slug, products);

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

        <div className="pt-6 lg:sticky lg:top-24 lg:self-start lg:pt-2">
          <nav aria-label="Breadcrumb" className="text-sm text-ink-soft">
            <Link href="/shop" className="hover:text-navy-800">
              Sarees
            </Link>
            {primaryCollection && (
              <>
                <span aria-hidden> / </span>
                <Link href={`/shop?collection=${primaryCollection.slug}`} className="hover:text-navy-800">
                  {primaryCollection.name}
                </Link>
              </>
            )}
          </nav>
          <h1 className="mt-2 text-[2rem] leading-[1.08] md:text-[2.75rem]">{product.name}</h1>
          {site.showPlaceholderNotes && product.nameIsPlaceholder && <Placeholder>Working title: replace with SAAJ&rsquo;s product name</Placeholder>}
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-[1.6rem] leading-tight text-ink">
              <Price product={product} />
            </p>
            <Availability product={product} />
          </div>

          <div className="mt-6">
            <ProductPurchase product={product} bar />
          </div>

          {product.description && <p className="mt-8 leading-[1.7] text-ink">{product.description}</p>}
          <dl className="mt-6 border-t border-sand-300">
            {[...(product.colours.length ? [{ label: "Colour", value: product.colours.map((c) => c.name).join(", ") }] : []), ...specs].map((s) => (
              <div key={s.label} className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-sand-300 py-3.5">
                <dt className="text-ink-soft">{s.label}</dt>
                <dd>{s.value ?? <span className="text-ink-soft">Ask us</span>}</dd>
              </div>
            ))}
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
