"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { mainNav, site } from "@/lib/site";
import { useStore } from "@/components/store/StoreProvider";
import { Logo } from "@/components/ui/Logo";
import { Overlay } from "@/components/ui/Overlay";
import { BagIcon, HeartIcon, InstagramIcon, MenuIcon, SearchIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { whatsappLink } from "@/lib/format";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function Header() {
  const pathname = usePathname();
  const { cartCount, wishlist, setCartOpen, setSearchOpen } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const iconBtn = "relative grid size-11 place-items-center rounded-full text-navy-800 transition-colors hover:bg-rose-50 hover:text-rose-600";

  return (
    <header className={`sticky top-0 z-50 border-b bg-white transition-colors duration-300 ${scrolled ? "border-sand-300" : "border-transparent"}`}>
      <div className="container-saaj grid h-15 grid-cols-[1fr_auto_1fr] items-center lg:h-18">
        <div className="-ml-2.5 flex lg:hidden">
          <button type="button" className={iconBtn} onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
            <MenuIcon size={24} />
          </button>
        </div>
        <div className="lg:order-first">
          <Logo />
        </div>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {mainNav.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-11 items-center rounded-full px-4 text-base transition-colors ${active ? "font-medium text-rose-600" : "text-navy-800 hover:bg-rose-50"}`}>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="-mr-2.5 flex items-center justify-end">
          <Link href="/wishlist" className={iconBtn} aria-label={`Wishlist (${wishlist.length} items)`}>
            <HeartIcon size={23} />
            {wishlist.length > 0 && <Badge count={wishlist.length} />}
          </Link>
          <button type="button" className={iconBtn} onClick={() => setSearchOpen(true)} aria-label="Search">
            <SearchIcon size={23} />
          </button>
          <button type="button" className={`${iconBtn} hidden lg:grid`} onClick={() => setCartOpen(true)} aria-label={`Shopping bag (${cartCount} items)`}>
            <BagIcon size={23} />
            {cartCount > 0 && <Badge count={cartCount} />}
          </button>
        </div>
      </div>

      <Overlay open={menuOpen} onClose={closeMenu} label="Menu" variant="left">
        <div className="flex min-h-full flex-col px-6 pt-5 pb-8">
          <Logo />
          <nav aria-label="Mobile" className="mt-8">
            <ul>
              {[...mainNav, { label: "Shipping and returns", href: "/shipping-returns" }].map((item) => (
                <li key={item.href} className="border-b border-sand-300">
                  <Link
                    href={item.href}
                    onClick={closeMenu}
                    aria-current={isActive(pathname, item.href) ? "page" : undefined}
                    className={`flex min-h-14 items-center font-display text-2xl ${isActive(pathname, item.href) ? "text-rose-600" : "text-navy-800"}`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto space-y-3 pt-10">
            <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="btn-whatsapp w-full">
              <WhatsAppIcon size={20} /> Chat on WhatsApp
            </a>
            <a href={site.instagram.url} target="_blank" rel="noopener noreferrer" className="btn-outline w-full">
              <InstagramIcon size={20} /> Follow on Instagram
            </a>
          </div>
        </div>
      </Overlay>
    </header>
  );
}

const Badge = ({ count }: { count: number }) => (
  <span className="absolute top-1 right-0.5 grid min-w-4.5 place-items-center rounded-full bg-rose-600 px-1 text-[0.7rem] leading-[1.15rem] font-medium text-white">{count}</span>
);
