import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SareeList } from "@/components/shop/SareeList";
import { PageHeader } from "@/components/ui/PageHeader";
import { collections, getCollection } from "@/lib/products";

export const generateStaticParams = () => collections.map((c) => ({ slug: c.slug }));
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const c = getCollection((await params).slug);
  if (!c) return {};
  const description = `${c.name} sarees from SAAJ, Goa. ${c.blurb} See photos and prices, and order online. Shipping across India.`;
  return { title: `${c.name} Sarees`, description, alternates: { canonical: `/collections/${c.slug}` }, openGraph: { title: `${c.name} sarees`, description } };
}

export default async function CollectionPage({ params }: PageProps<"/collections/[slug]">) {
  const c = getCollection((await params).slug);
  if (!c) notFound();
  return (
    <>
      <PageHeader crumbs={[{ label: "Collections", href: "/collections" }, { label: c.name }]} title={c.name} intro={c.blurb} />
      <SareeList collection={c.slug} />
    </>
  );
}
