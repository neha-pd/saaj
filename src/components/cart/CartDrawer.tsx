"use client";

import { useCallback } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { Overlay } from "@/components/ui/Overlay";
import { CartContents } from "./CartContents";

export function CartDrawer() {
  const { cartOpen, setCartOpen, cartCount } = useStore();
  const close = useCallback(() => setCartOpen(false), [setCartOpen]);

  return (
    <Overlay open={cartOpen} onClose={close} label="Your bag" variant="right">
      <div className="flex min-h-full flex-col px-6 pt-5">
        <div className="mb-1 flex min-h-11 items-center gap-3 pr-12">
          <h2 className="text-[2.1rem]">Your bag</h2>
          {cartCount > 0 && <span className="pt-1 font-semibold text-ink-soft">{cartCount === 1 ? "1 saree" : `${cartCount} sarees`}</span>}
        </div>
        <CartContents onNavigate={close} />
        {cartCount === 0 && <div className="pb-6" />}
      </div>
    </Overlay>
  );
}
