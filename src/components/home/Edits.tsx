import Image from "next/image";
import Link from "next/link";
import { SectionHeading } from "@/components/ui/SectionHeading";

const zoom = "object-cover transition-transform duration-500 ease-[var(--ease-silk)] group-hover:scale-[1.03]";

/** The collections, each with its own photograph. Two wide pictures and two tall ones. */
export function Edits() {
  return (
    <section className="bg-rose-50 py-14 md:py-24" aria-labelledby="edits-heading">
      <div className="container-saaj">
        <SectionHeading id="edits-heading" accent="collections" link={{ href: "/collections", label: "See all" }}>
          Our
        </SectionHeading>
        <div className="mt-6 grid grid-cols-2 gap-3 md:mt-10 md:gap-5 lg:grid-cols-12">
          <Wide href="/shop?collection=festive-edit" photo="/site/b-festive.webp" title="Festive" button="Shop festive" />
          <Tall href="/shop?collection=zari-and-buti" photo="/site/k-zari.webp" title="Zari and buti" />
          <Tall href="/shop?collection=embroidered" photo="/site/k-embroidered.webp" title="Embroidered" />
          <Wide href="/shop?collection=everyday-elegance" photo="/site/b-everyday.webp" title="Everyday" button="Shop everyday" light />
        </div>
      </div>
    </section>
  );
}

function Wide({ href, photo, title, button, light = false }: { href: string; photo: string; title: string; button: string; light?: boolean }) {
  return (
    <Link href={href} className="group relative col-span-2 block aspect-[4/3] overflow-hidden rounded-2xl bg-ivory-200 sm:aspect-[3/2] lg:col-span-8 lg:aspect-auto lg:h-[32rem]">
      <Image src={photo} alt="" fill sizes="(min-width: 1024px) 62vw, 94vw" className={`${zoom} object-[80%_40%]`} />
      <span className="absolute inset-y-0 left-0 flex w-1/2 flex-col items-start gap-3 p-4 md:justify-center md:gap-5 md:p-10">
        <span className={`font-display text-[1.75rem] leading-none italic md:text-5xl ${light ? "text-navy-800" : "text-white"}`}>{title}</span>
        <span className={`flex min-h-11 items-center rounded-full px-4 text-[0.95rem] font-medium whitespace-nowrap transition-colors md:px-6 md:text-base ${light ? "bg-navy-800 text-white group-hover:bg-navy-950" : "bg-white text-navy-800 group-hover:bg-rose-50"}`}>{button}</span>
      </span>
    </Link>
  );
}

const Tall = ({ href, photo, title }: { href: string; photo: string; title: string }) => (
  <Link href={href} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-ivory-200 lg:col-span-4 lg:aspect-auto lg:h-[32rem]">
    <Image src={photo} alt="" fill sizes="(min-width: 1024px) 31vw, 46vw" className={`${zoom} object-bottom`} />
    <span className="pill absolute inset-x-2.5 bottom-2.5 md:inset-x-4 md:bottom-4">{title}</span>
  </Link>
);
