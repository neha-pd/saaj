"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fabricLink, fabricsOf, useShownHome } from "@/components/home/shown";
import { InstagramIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { Roundel } from "@/components/ui/Logo";
import { whatsappLink } from "@/lib/format";
import { useCatalogue } from "@/lib/live-catalogue";
import { SHOP_ON } from "@/lib/shop-api";
import { site } from "@/lib/site";

/** Pages where someone is busy with their own order. They get one slim line instead of the full footer. */
const BUSY = /^\/(checkout|cart|order|account|wishlist|unsubscribe)\b/;

export function Footer() {
  const { products } = useCatalogue();
  const home = useShownHome();
  const path = usePathname();
  const front = path === "/";

  if (BUSY.test(path)) {
    return (
      <footer className="sj-foot sj-slim">
        <Link href="/" className="sj-name" aria-label={`${site.name}, home page`}>
          <Roundel className="size-12" />
          <b>{site.name}</b>
        </Link>
        <nav aria-label="Help">
          {[["Shipping and returns", "/shipping-returns"], ["Questions", "/contact#faq"], ["Contact", "/contact"], ["Privacy", "/privacy-policy"], ["Terms", "/terms"]].map(([label, href]) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
        </nav>
        <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="btn bg-sun text-navy-950 hover:bg-white min-[900px]:hidden">
          <WhatsAppIcon size={20} /> Message us
        </a>
      </footer>
    );
  }

  const columns = [
    {
      title: "Shop",
      links: [
        { label: "All sarees", href: "/shop" },
        { label: "New in", href: "/shop?sort=newest" },
        ...fabricsOf(products, home).slice(0, 1).map((f) => ({ label: f.name, href: fabricLink(f.name) })),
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
      {front && (
        <div className="sj-pic">
          <Image src="/site/h-line.webp" alt="Handloom sarees drying on a line between two palms at sunset" width={1920} height={1280} sizes="100vw" />
        </div>
      )}
      <div className="sj-cols">
        <div className="sj-say">
          <Link href="/" className="sj-name" aria-label={`${site.name}, home page`}>
            <Roundel className="size-16" />
            <b>{site.name}</b>
          </Link>
          <p>
            {site.tagline}. {site.address}.
          </p>
          <div className="sj-talk">
            <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="btn bg-sun text-navy-950 hover:bg-white">
              <WhatsAppIcon size={20} /> WhatsApp
            </a>
            <a href={site.instagram.url} target="_blank" rel="noopener noreferrer" className="btn-outline-light">
              <InstagramIcon size={20} strokeWidth={1.8} /> Instagram
            </a>
          </div>
          <div className="sj-reach">
            <a href={`tel:+${site.whatsappNumber}`}>{site.phoneDisplay}</a>
            <a href={`mailto:${site.email}`}>{site.email}</a>
          </div>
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
      <div className="sj-fine flex flex-wrap items-center gap-x-6 border-t border-white/15 px-[var(--pad)] py-1 text-[0.95rem] min-[900px]:pr-28 text-white/75">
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
