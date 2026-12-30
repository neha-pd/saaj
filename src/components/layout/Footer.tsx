"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fabricLink, fabricsOf, useShownHome } from "@/components/home/shown";
import { InstagramIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { Roundel } from "@/components/ui/Logo";
import { whatsappLink } from "@/lib/format";
import { priceBands } from "@/lib/home-content";
import { useCatalogue } from "@/lib/live-catalogue";
import { SHOP_ON } from "@/lib/shop-api";
import { site } from "@/lib/site";

export function Footer() {
  const { products } = useCatalogue();
  const home = useShownHome();
  const ordering = usePathname().startsWith("/checkout");
  const [cheapest] = priceBands(home);

  const columns = [
    {
      title: "Shop",
      links: [
        { label: "All sarees", href: "/shop" },
        { label: "New in", href: "/shop?sort=newest" },
        ...fabricsOf(products, home).slice(0, 3).map((f) => ({ label: f.name, href: fabricLink(f.name) })),
        { label: cheapest.label, href: `/shop?price=${cheapest.id}` },
        { label: "Collections", href: "/collections" },
      ],
    },
    {
      title: "Help",
      links: [
        { label: "Shipping and returns", href: "/shipping-returns" },
        { label: "Questions", href: "/contact#faq" },
        { label: "Contact", href: "/contact" },
        ...(SHOP_ON ? [{ label: "Your account", href: "/account" }] : []),
      ],
    },
    {
      title: "About",
      links: [
        { label: "Our story", href: "/our-story" },
        { label: "About handloom", href: "/handloom-craft" },
        ...(home.off.includes("stalls") ? [] : [{ label: "Our stalls", href: "/#stalls" }]),
      ],
    },
  ];

  return (
    <footer className="sj-foot">
      {!ordering && (
        <div className="sj-pic">
          <Image src="/site/h-line.webp" alt="Handloom sarees drying on a line between two palms at sunset" width={1920} height={1280} sizes="100vw" />
        </div>
      )}
      <div className="sj-cols">
        <div className="sj-say">
          <b>{site.name}</b>
          <div className="mt-7 flex items-center gap-4">
            <Roundel className="size-18" />
            <p className="!m-0">
              {site.tagline}.<br />
              {site.address}.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="btn bg-sun text-navy-950 hover:bg-white">
              <WhatsAppIcon size={20} /> Message us on WhatsApp
            </a>
            <a href={site.instagram.url} target="_blank" rel="noopener noreferrer" className="btn-outline-light">
              <InstagramIcon size={20} strokeWidth={1.8} /> Instagram
            </a>
          </div>
          <ul className="mt-5">
            <li>
              <a href={`tel:+${site.whatsappNumber}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                {site.phoneDisplay}
              </a>
            </li>
            <li>
              <a href={`mailto:${site.email}`} className="inline-flex min-h-11 items-center break-all underline-offset-4 hover:underline">
                {site.email}
              </a>
            </li>
          </ul>
        </div>
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="!text-white/70">{c.title}</h2>
            {c.links.map((l) => (
              <Link key={l.label} href={l.href}>
                {l.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="sj-fine flex flex-wrap items-center gap-x-6 border-t border-white/15 px-[var(--pad)] py-2.5 text-[0.95rem] min-[900px]:pr-28 text-white/75">
        <p className="mr-auto py-2">
          © 2026 {site.fullName.replace(" – ", ", ")}. {site.policies.shipping}.
        </p>
        {[["Privacy", "/privacy-policy"], ["Terms", "/terms"]].map(([label, href]) => (
          <Link key={href} href={href} className="flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline">
            {label}
          </Link>
        ))}
      </div>
    </footer>
  );
}
