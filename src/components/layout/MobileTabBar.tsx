"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/components/store/StoreProvider";
import { BagIcon, HeartIcon, HomeIcon, SearchIcon, ShopIcon } from "@/components/ui/Icons";

/** Bottom bar on phones and tablets. While ordering it steps aside, so nothing distracts from the form. */
export function MobileTabBar() {
  const pathname = usePathname();
  const { cartCount, wishlist, setCartOpen, setSearchOpen } = useStore();
  if (pathname.startsWith("/checkout")) return null;
  const icon = { size: 24, strokeWidth: 1.8 };
  const here = (on: boolean) => (on ? ("page" as const) : undefined);

  return (
    <nav aria-label="Quick links" className="sj-tabs">
      <Link href="/" aria-current={here(pathname === "/")}>
        <HomeIcon {...icon} /> Home
      </Link>
      <Link href="/shop" aria-current={here(/^\/(shop|sarees|collections|products|saree)\b/.test(pathname))}>
        <ShopIcon {...icon} /> Sarees
      </Link>
      <button type="button" onClick={() => setSearchOpen(true)}>
        <SearchIcon {...icon} /> Search
      </button>
      <Link href="/wishlist" aria-label={`Saved, ${wishlist.length}`} aria-current={here(pathname.startsWith("/wishlist"))}>
        <HeartIcon {...icon} /> Saved
        <em>{wishlist.length || ""}</em>
      </Link>
      <button type="button" data-bagopen onClick={() => setCartOpen(true)} aria-label={`Bag, ${cartCount}`} aria-current={here(pathname.startsWith("/cart"))}>
        <BagIcon {...icon} /> Bag
        <em>{cartCount || ""}</em>
      </button>
    </nav>
  );
}
