import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SareeList } from "@/components/shop/SareeList";
import { PageHeader } from "@/components/ui/PageHeader";
import { FAMILIES, colourFromPath, colourPath } from "@/lib/colours";

/** One page per colour, so "pink saree" can find its own page on Google. The server hides the ones with no sarees. */
export const generateStaticParams = () => FAMILIES.map((f) => ({ colour: colourPath(f.name) }));
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/sarees/[colour]">): Promise<Metadata> {
  const { colour } = await params;
  const family = colourFromPath(colour);
  if (!family) return {};
  const description = `${family} sarees chosen one by one by SAAJ in Goa. See each saree's photos, price and pieces left, and order online. Shipping across India.`;
  return { title: `${family} Sarees Online`, description, alternates: { canonical: `/sarees/${colour}` }, openGraph: { title: `${family} sarees`, description } };
}

export default async function ColourPage({ params }: PageProps<"/sarees/[colour]">) {
  const family = colourFromPath((await params).colour);
  if (!family) notFound();
  return (
    <>
      <PageHeader crumbs={[{ label: "Sarees", href: "/shop" }, { label: family }]} title={<>{family} <em className="text-rose-600">sarees</em></>} />
      <SareeList colour={family} />
    </>
  );
}
