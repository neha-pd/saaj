import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductView } from "@/components/product/ProductView";
import { getProduct, products } from "@/lib/products";
import { site } from "@/lib/site";

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) return {};
  return {
    title: product.name,
    description: product.description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: product.name,
      description: product.description,
      images: product.images.map((i) => ({ url: i.src, width: i.width, height: i.height, alt: i.alt })),
    },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) notFound();

  // Only include `offers` when a real price exists — never publish an invented price.
  const url = `${site.url}/products/${product.slug}/`;
  const saree = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((i) => `${site.url}${i.src}`),
    brand: { "@type": "Brand", name: site.fullName },
    color: product.colours.map((c) => c.name).join(", "),
    ...(product.fabric && { material: product.fabric }),
    ...(product.price != null && {
      offers: {
        "@type": "Offer",
        price: product.price,
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
        url,
      },
    }),
  };
  const path = [{ name: "Home", item: `${site.url}/` }, { name: "Sarees", item: `${site.url}/shop/` }, { name: product.name, item: url }];
  const jsonLd = [saree, { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: path.map((p, i) => ({ "@type": "ListItem", position: i + 1, ...p })) }];

  return (
    <>
      {/* On the live site the server replaces this with the current price and stock. */}
      <script
        data-product=""
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <ProductView slug={product.slug} />
    </>
  );
}
