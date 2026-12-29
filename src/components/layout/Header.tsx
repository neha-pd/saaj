"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { mainNav, site } from "@/lib/site";
import { useStore } from "@/components/store/StoreProvider";
import { Logo } from "@/components/ui/Logo";
import { Overlay } from "@/components/ui/Overlay";
import { BagIcon, HeartIcon, InstagramIcon, MenuIcon, SearchIcon, UserIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { useAccount } from "@/lib/account";
import { SHOP_ON } from "@/lib/shop-api";
import { ShopPanel } from "./ShopPanel";
import { whatsappLink } from "@/lib/format";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function Header() {
  const pathname = usePathname();
  const { cartCount, wishlist, setCartOpen, setSearchOpen } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const iconBtn = "relative grid size-11 place-items-center rounded-full text-navy-800 transition-colors hover:bg-rose-50 hover:text-rose-600";

  const { me } = useAccount();
  const openPanel = (open: boolean) => {
    clearTimeout(wait.current);
    // A short pause, so crossing the word with the mouse doesn't open the panel.
    wait.current = setTimeout(() => setPanel(open), open ? 120 : 180);
  };

  return (
    <header className="sticky top-0 z-50 bg-white" onKeyDown={(e) => e.key === "Escape" && setPanel(false)}>
      <div className="container-saaj grid h-15 grid-cols-[1fr_auto_1fr] items-center lg:h-20">
        <div className="-ml-2.5 flex lg:hidden">
          <button type="button" className={iconBtn} onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
            <MenuIcon size={24} />
          </button>
        </div>
        <nav aria-label="Main" className="-ml-4 hidden lg:block">
          <ul className="flex items-center">
            {mainNav.map((item) => {
              const active = isActive(pathname, item.href);
              const shop = item.href === "/shop";
              return (
                <li key={item.href} onMouseEnter={shop ? () => openPanel(true) : undefined} onMouseLeave={shop ? () => openPanel(false) : undefined}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setPanel(false)}
                    className={`relative flex min-h-11 items-center px-3 text-base transition-colors after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:origin-left after:rounded-full after:bg-rose-600 after:transition-transform after:duration-300 xl:px-4 xl:after:inset-x-4 ${active ? "text-rose-600 after:scale-x-100" : "text-navy-800 after:scale-x-0 hover:after:scale-x-100"}`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <Logo />

        <div className="-mr-2.5 flex items-center justify-end">
          <button type="button" className={iconBtn} onClick={() => setSearchOpen(true)} aria-label="Search">
            <SearchIcon size={23} />
          </button>
          <Link href="/wishlist" className={iconBtn} aria-label={`Wishlist (${wishlist.length} items)`}>
            <HeartIcon size={23} />
            {wishlist.length > 0 && <Badge count={wishlist.length} />}
          </Link>
          {SHOP_ON && (
            <Link href="/account" className={`${iconBtn} hidden lg:grid`} aria-label={me ? `Your account, ${me.name}` : "Sign in or join"}>
              {me ? <span className="grid size-8 place-items-center rounded-full bg-rose-600 font-medium text-white">{(me.name[0] ?? "S").toUpperCase()}</span> : <UserIcon size={23} />}
            </Link>
          )}
          <button type="button" className={`${iconBtn} hidden lg:grid`} onClick={() => setCartOpen(true)} aria-label={`Shopping bag (${cartCount} items)`}>
            <BagIcon size={23} />
            {cartCount > 0 && <Badge count={cartCount} />}
          </button>
        </div>
      </div>
      <div aria-hidden className="zari" />

      {panel && (
        <div className="absolute inset-x-0 top-full hidden animate-fade-in border-b border-sand-300 bg-white [animation-duration:160ms] lg:block" onMouseEnter={() => openPanel(true)} onMouseLeave={() => openPanel(false)}>
          <ShopPanel onGo={() => setPanel(false)} />
        </div>
      )}

      <Overlay open={menuOpen} onClose={closeMenu} label="Menu" variant="left">
        <div className="flex min-h-full flex-col px-6 pt-5 pb-8">
          <Logo />
          <nav aria-label="Mobile" className="mt-8">
            <ul>
              {[...mainNav, ...(SHOP_ON ? [{ label: me ? "Your account" : "Sign in or join", href: "/account" }] : []), { label: "Shipping and returns", href: "/shipping-returns" }].map((item) => (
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
