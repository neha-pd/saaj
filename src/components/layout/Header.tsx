"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useShownHome } from "@/components/home/shown";
import { useStore } from "@/components/store/StoreProvider";
import { BagIcon, ChevronDownIcon, HeartIcon, InstagramIcon, MenuIcon, SearchIcon, UserIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { Logo } from "@/components/ui/Logo";
import { Overlay } from "@/components/ui/Overlay";
import { useAccount } from "@/lib/account";
import { whatsappLink } from "@/lib/format";
import { SHOP_ON } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { AnnouncementBar } from "./AnnouncementBar";
import { ShopPanel } from "./ShopPanel";

const NEW_IN = "/shop?sort=newest";

export function Header() {
  const pathname = usePathname();
  const { cartCount, wishlist, setCartOpen, setSearchOpen } = useStore();
  const { me } = useAccount();
  const stalls = !useShownHome().off.includes("stalls");
  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const word = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closePanel = () => {
    clearTimeout(wait.current);
    setPanel(false);
  };
  useEffect(() => () => clearTimeout(wait.current), []);

  // Only a mouse opens the panel by passing over it. A finger or the keyboard presses the word.
  const hover = (open: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(wait.current);
    // A short pause, so crossing the word doesn't open it and leaving for a moment doesn't close it.
    wait.current = setTimeout(() => setPanel(open), open ? 110 : 220);
  };

  const account = me ? me.name.split(" ")[0].slice(0, 10) || "Account" : "Account";
  const links = [
    { label: "New in", href: NEW_IN },
    ...(stalls ? [{ label: "Stalls", href: "/#stalls" }] : []),
    { label: "About", href: "/our-story" },
  ];
  const here = (href: string) => (pathname === href ? ("page" as const) : undefined);

  return (
    <header
      className="sj-head"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !panel) return;
        closePanel();
        word.current?.focus();
      }}
      // Leaving the menu with the Tab key closes it.
      onBlur={(e) => panel && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node) && closePanel()}
    >
      <AnnouncementBar />
      <div className="sj-bar2">
        <Logo />
        <nav aria-label="Main" className="sj-menu">
          <button ref={word} type="button" aria-expanded={panel} aria-controls="shop-panel" onPointerEnter={hover(true)} onPointerLeave={hover(false)} onClick={() => (panel ? closePanel() : setPanel(true))}>
            Sarees <ChevronDownIcon strokeWidth={2.4} className="!size-4" />
          </button>
          {links.map((l) => (
            <Link key={l.label} href={l.href} onClick={closePanel} aria-current={here(l.href)}>
              {l.label}
            </Link>
          ))}
        </nav>
        <button type="button" onClick={() => setSearchOpen(true)} className="sj-find" aria-label="Search sarees">
          <SearchIcon size={22} strokeWidth={2} className="shrink-0" />
          <span>Search a colour, fabric or name</span>
        </button>
        <div className="sj-tools">
          <Link href="/wishlist" className="max-[899px]:!hidden" aria-label={`Saved, ${wishlist.length}`} aria-current={here("/wishlist")}>
            <HeartIcon size={24} strokeWidth={1.8} />
            <span className="pt-0.5 max-[1180px]:hidden">Saved</span>
            <em>{wishlist.length || ""}</em>
          </Link>
          {SHOP_ON && (
            <Link href="/account" aria-label={me ? `Your account, ${me.name}` : "Your account: sign in or join"} aria-current={here("/account")} className="max-[899px]:min-w-11 max-[899px]:justify-center">
              <UserIcon size={24} strokeWidth={1.8} />
              <span className="pt-0.5 max-[1180px]:hidden">{account}</span>
            </Link>
          )}
          <button type="button" data-bagopen onClick={() => setCartOpen(true)} aria-label={`Bag, ${cartCount}`} className="max-[899px]:min-w-11 max-[899px]:justify-center">
            <BagIcon size={24} strokeWidth={1.8} />
            <span className="pt-0.5 max-[899px]:hidden">Bag</span>
            <em>{cartCount || ""}</em>
          </button>
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Menu" aria-expanded={menuOpen} className="min-[900px]:!hidden max-[899px]:min-w-11 max-[899px]:justify-center">
            <MenuIcon size={26} strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {panel && (
        <div className="animate-fade-in [animation-duration:160ms] max-[899px]:hidden" onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
          <ShopPanel id="shop-panel" onGo={closePanel} />
        </div>
      )}

      <Overlay open={menuOpen} onClose={closeMenu} label="Menu" variant="left">
        <div className="flex min-h-full flex-col px-5 pt-4 pb-8">
          <Logo />
          <nav aria-label="Menu" className="mt-6 border-t border-sand-300">
            {[
              { label: "All sarees", href: "/shop" },
              { label: "New in", href: NEW_IN },
              { label: "Collections", href: "/collections" },
              ...(stalls ? [{ label: "Stalls", href: "/#stalls" }] : []),
              { label: "Our story", href: "/our-story" },
              { label: "About handloom", href: "/handloom-craft" },
              ...(SHOP_ON ? [{ label: me ? "Your account" : "Sign in or join", href: "/account" }] : []),
              { label: "Shipping and returns", href: "/shipping-returns" },
              { label: "Contact", href: "/contact" },
            ].map((l) => (
              <Link key={l.label} href={l.href} onClick={closeMenu} aria-current={here(l.href)} className="flex min-h-13 items-center border-b border-sand-300 pt-0.5 text-xl font-semibold text-navy-800 aria-[current=page]:text-rose-600">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto grid gap-3 pt-8">
            <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="btn-whatsapp">
              <WhatsAppIcon size={20} /> Chat on WhatsApp
            </a>
            <a href={site.instagram.url} target="_blank" rel="noopener noreferrer" className="btn-outline">
              <InstagramIcon size={20} strokeWidth={1.8} /> Follow on Instagram
            </a>
          </div>
        </div>
      </Overlay>
    </header>
  );
}
