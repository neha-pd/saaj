import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { InstagramIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { whatsappLink } from "@/lib/format";
import { collections } from "@/lib/products";
import { site } from "@/lib/site";

const columns = [
  { title: "Shop", links: [{ label: "All sarees", href: "/shop" }, ...collections.map((c) => ({ label: c.name, href: `/shop?collection=${c.slug}` }))] },
  {
    title: "SAAJ",
    links: [
      { label: "Our story", href: "/our-story" },
      { label: "About handloom", href: "/handloom-craft" },
      { label: "Contact", href: "/contact" },
      { label: "Questions", href: "/contact#faq" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Shipping and returns", href: "/shipping-returns" },
      { label: "Privacy", href: "/privacy-policy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

export function Footer() {
  const line = "flex min-h-10 items-center text-white/85 transition-colors hover:text-white";
  return (
    <footer className="bg-navy-800 text-white">
      <div className="container-saaj grid gap-12 py-14 lg:grid-cols-[1.2fr_2fr] lg:gap-20 lg:py-20">
        <div>
          <Logo tone="light" />
          <p className="mt-5 max-w-xs leading-relaxed text-white/85">
            {site.bioLine}. {site.address}.
          </p>
          <ul className="mt-4">
            <li>
              <a href={`tel:+${site.whatsappNumber}`} className={line}>
                {site.phoneDisplay}
              </a>
            </li>
            <li>
              <a href={`mailto:${site.email}`} className={`${line} break-all`}>
                {site.email}
              </a>
            </li>
          </ul>
          <div className="mt-5 flex gap-3">
            {[
              { href: site.instagram.url, label: "SAAJ on Instagram", Icon: InstagramIcon },
              { href: whatsappLink("Hello SAAJ!"), label: "Chat with SAAJ on WhatsApp", Icon: WhatsAppIcon },
            ].map(({ href, label, Icon }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="grid size-12 place-items-center rounded-full border border-white/30 transition-colors hover:bg-white hover:text-navy-800">
                <Icon size={21} />
              </a>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="mb-2 !font-sans text-base !font-medium !tracking-normal !text-white">{col.title}</h2>
              <ul>
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className={line}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <p className="container-saaj border-t border-white/15 py-6 text-sm text-white/75">
        © 2026 {site.fullName}. {site.policies.shipping}.
      </p>
    </footer>
  );
}
