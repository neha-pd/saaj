"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/components/store/StoreProvider";
import { BagIcon, HomeIcon, ShopIcon, UserIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { useAccount } from "@/lib/account";
import { whatsappLink } from "@/lib/format";

/** Bottom bar on phones and tablets. A saree's own page shows its buying buttons there instead. */
export function MobileTabBar() {
  const pathname = usePathname();
  const { cartCount, setCartOpen } = useStore();
  const { me } = useAccount();
  if (/^\/(products|saree|checkout)\b/.test(pathname)) return null;

  const tab = "relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8rem] font-medium transition-colors";
  const tone = (active: boolean) => (active ? "text-rose-600" : "text-navy-800");

  return (
    <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-40 border-t border-sand-300 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        <Link href="/" className={`${tab} ${tone(pathname === "/")}`} aria-current={pathname === "/" ? "page" : undefined}>
          <HomeIcon size={23} /> Home
        </Link>
        <Link href="/shop" className={`${tab} ${tone(pathname.startsWith("/shop"))}`} aria-current={pathname.startsWith("/shop") ? "page" : undefined}>
          <ShopIcon size={23} /> Shop
        </Link>
        <button type="button" onClick={() => setCartOpen(true)} className={`${tab} ${tone(pathname.startsWith("/cart"))}`} aria-label={`Bag (${cartCount} items)`}>
          <BagIcon size={23} /> Bag
          {cartCount > 0 && <span className="absolute top-2 left-1/2 ml-2 grid min-w-4.5 place-items-center rounded-full bg-rose-600 px-1 text-[0.7rem] leading-[1.15rem] text-white">{cartCount}</span>}
        </button>
        <Link href="/account" className={`${tab} ${tone(pathname.startsWith("/account"))}`} aria-current={pathname.startsWith("/account") ? "page" : undefined}>
          <UserIcon size={23} /> {me ? me.name.split(" ")[0].slice(0, 9) || "You" : "Account"}
        </Link>
        <a href={whatsappLink("Hello SAAJ! I'd like to know more about your sarees.")} target="_blank" rel="noopener noreferrer" className={`${tab} text-[#1f7a4d]`}>
          <WhatsAppIcon size={23} /> Chat
        </a>
      </div>
    </nav>
  );
}
