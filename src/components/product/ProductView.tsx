"use client";

import Link from "next/link";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, getProduct, relatedProducts } from "@/lib/products";
import { site } from "@/lib/site";
import { InstagramIcon } from "@/components/ui/Icons";
import { Ornament } from "@/components/ui/Ornament";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";
import { Availability, Price } from "./ProductBits";
import { ProductCard } from "./ProductCard";
import { ProductGallery } from "./ProductGallery";
import { ProductPurchase } from "./ProductPurchase";
import { Swatches } from "./Swatches";

const DETAILS_ON_REQUEST = "Details on request";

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
    { label: "Weaving technique", value: product.weave },
    { label: "Saree length", value: product.length },
    { label: "Blouse piece", value: product.blousePiece },
  ];

  return (
    <>
      <div className="container-saaj pt-6 pb-20 md:pt-10">
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="flex flex-wrap gap-2 text-[0.7rem] tracking-[0.18em] text-ink-soft uppercase">
            <li>
              <Link href="/" className="hover:text-navy-800">Home</Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/shop" className="hover:text-navy-800">Shop</Link>
            </li>
            {primaryCollection && (
              <>
                <li aria-hidden>/</li>
                <li>
                  <Link href={`/shop?collection=${primaryCollection.slug}`} className="hover:text-navy-800">
                    {primaryCollection.name}
                  </Link>
                </li>
              </>
            )}
          </ol>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <ProductGallery images={product.images} name={product.name} />

          <div className="lg:sticky lg:top-28 lg:self-start">
            {product.badge && <p className="eyebrow mb-4 text-rose-600">{product.badge}</p>}
            <h1 className="text-4xl leading-[1.08] md:text-5xl">{product.name}</h1>
            {site.showPlaceholderNotes && product.nameIsPlaceholder && (
              <p className="mt-2">
                <Placeholder>Working title — replace with SAAJ&rsquo;s product name</Placeholder>
              </p>
            )}
            <p className={`mt-5 text-2xl ${product.price == null ? "font-display text-rose-700 italic" : "text-ink"}`}>
              <Price product={product} />
            </p>
            <Availability product={product} className="mt-2" />
            <Ornament className="mt-6" />

            <p className="mt-6 leading-[1.85] text-ink-soft">{product.description}</p>

            {product.colours.length > 0 && (
              <div className="mt-7 flex items-center gap-4">
                <span className="eyebrow text-navy-800">Colours</span>
                <Swatches colours={product.colours} />
                <span className="text-sm text-ink-soft">{product.colours.map((c) => c.name).join(" · ")}</span>
              </div>
            )}
            <p className="mt-2 text-xs text-ink-soft">Looking for another colour? Ask us on WhatsApp.</p>

            <div className="mt-8">
              <ProductPurchase product={product} />
            </div>

            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-sand-300 pt-8">
              {specs.map((s) => (
                <div key={s.label}>
                  <dt className="eyebrow text-navy-800">{s.label}</dt>
                  <dd className={`mt-1.5 text-sm ${s.value ? "text-ink" : "text-ink-soft italic"}`}>{s.value ?? DETAILS_ON_REQUEST}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 divide-y divide-sand-300 border-y border-sand-300">
              <details className="group py-5" open>
                <summary className="flex cursor-pointer list-none items-center justify-between eyebrow text-navy-800">
                  Care instructions
                  <span aria-hidden className="text-lg transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-4 text-sm leading-relaxed text-ink-soft">
                  {product.care ?? (
                    <>
                      Care guidance for this saree will be shared with your order. <Placeholder>Add verified care instructions</Placeholder>
                    </>
                  )}
                </p>
              </details>
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between eyebrow text-navy-800">
                  Delivery &amp; policies
                  <span aria-hidden className="text-lg transition group-open:rotate-45">+</span>
                </summary>
                <ul className="mt-4 space-y-2 text-sm leading-relaxed text-ink-soft">
                  <li>{site.policies.shipping} — we ship across India.</li>
                  <li>Prepaid orders only — {site.policies.cod.toLowerCase()}.</li>
                  <li>All sales are final — {site.policies.returns.toLowerCase()}.</li>
                  <li>
                    Delivery timelines are shared when your order is confirmed. <Placeholder>Add standard dispatch &amp; delivery times</Placeholder>
                  </li>
                </ul>
                <Link href="/shipping-returns" className="mt-3 inline-block text-xs tracking-wide text-navy-800 underline underline-offset-4">
                  Read shipping &amp; returns
                </Link>
              </details>
            </div>

            {product.instagramUrl && (
              <a
                href={product.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 text-[0.72rem] font-medium tracking-[0.18em] text-navy-800 uppercase hover:text-rose-600"
              >
                <InstagramIcon size={16} /> See this saree on Instagram
              </a>
            )}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="bg-ivory-100 py-20" aria-labelledby="related-heading">
          <div className="container-saaj">
            <SectionHeading eyebrow="You may also love" title={<span id="related-heading">More from SAAJ</span>} />
            <ul className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 md:gap-x-6 lg:grid-cols-4">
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
