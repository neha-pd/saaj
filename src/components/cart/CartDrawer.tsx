"use client";

import { useCallback } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { Overlay } from "@/components/ui/Overlay";
import { CartContents } from "./CartContents";

export function CartDrawer() {
  const { cartOpen, setCartOpen, cartCount } = useStore();
  const close = useCallback(() => setCartOpen(false), [setCartOpen]);

  return (
    <Overlay open={cartOpen} onClose={close} label="Shopping bag" variant="right">
      <div className="flex min-h-full flex-col px-6 pt-6 pb-8">
        <div className="mb-2 flex items-baseline gap-3 pr-10">
          <h2 className="text-[1.9rem]">Your bag</h2>
          {cartCount > 0 && <span className="text-ink-soft">{cartCount === 1 ? "1 saree" : `${cartCount} sarees`}</span>}
        </div>
        <CartContents onNavigate={close} />
      </div>
    </Overlay>
  );
}
