"use client";

/**
 * Bag and wishlist, kept in this browser (localStorage). Prices and stock come from
 * the live catalogue; the server checks both again when the order is placed.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getProduct, type Product } from "@/lib/products";
import { useCatalogue } from "@/lib/live-catalogue";
import { SHOP_ON } from "@/lib/shop-api";
import { count } from "@/lib/visits";
import { flyToBag } from "./fly";

export type CartItem = { slug: string; colour?: string; qty: number };

type StoreState = {
  cart: CartItem[];
  wishlist: string[];
  cartOpen: boolean;
  searchOpen: boolean;
  toast: string | null;
};

type StoreApi = StoreState & {
  addToCart: (slug: string, colour?: string, qty?: number, opts?: { quiet?: boolean; from?: Element | null }) => void;
  updateQty: (slug: string, colour: string | undefined, qty: number) => void;
  removeFromCart: (slug: string, colour?: string) => void;
  clearCart: () => void;
  toggleWishlist: (slug: string) => void;
  isWishlisted: (slug: string) => boolean;
  setCartOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  cartLines: { item: CartItem; product: Product }[];
  cartCount: number;
  /** true once the saved bag has been read, so pages don't flash "your bag is empty". */
  ready: boolean;
};

const StoreContext = createContext<StoreApi | null>(null);

const CART_KEY = "saaj.cart.v1";
const WISHLIST_KEY = "saaj.wishlist.v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const sameLine = (a: CartItem, slug: string, colour?: string) =>
  a.slug === slug && (a.colour ?? "") === (colour ?? "");

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const { products } = useCatalogue();

  useEffect(() => {
    // Without a backend the built catalogue is complete, so drop items it doesn't have.
    // With one, a saree may be newer than this build: the live list decides what shows.
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    setCart(read<CartItem[]>(CART_KEY, []).filter((i) => SHOP_ON || getProduct(i.slug)));
    setWishlist(read<string[]>(WISHLIST_KEY, []).filter((s) => SHOP_ON || getProduct(s)));
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart, hydrated]);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist, hydrated]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const addToCart = useCallback((slug: string, colour?: string, qty = 1, opts?: { quiet?: boolean; from?: Element | null }) => {
    count("bag", slug);
    setCart((prev) => {
      const existing = prev.find((i) => sameLine(i, slug, colour));
      if (existing) {
        return prev.map((i) => (i === existing ? { ...i, qty: Math.min(i.qty + qty, 10) } : i));
      }
      return [...prev, { slug, colour, qty }];
    });
    // The photo flies to the bag first, then the bag opens. `from` is the button that was pressed.
    if (!opts?.quiet) void flyToBag(opts?.from ?? document.activeElement).then(() => {
      setSearchOpen(false);
      setToast(null);
      setCartOpen(true);
    });
  }, []);

  const updateQty = useCallback((slug: string, colour: string | undefined, qty: number) => {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((i) => !sameLine(i, slug, colour))
        : prev.map((i) => (sameLine(i, slug, colour) ? { ...i, qty: Math.min(qty, 10) } : i)),
    );
  }, []);

  const removeFromCart = useCallback((slug: string, colour?: string) => {
    setCart((prev) => prev.filter((i) => !sameLine(i, slug, colour)));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback((slug: string) => {
    setWishlist((prev) => {
      const has = prev.includes(slug);
      setToast(has ? "Taken out of saved" : "Saved");
      return has ? prev.filter((s) => s !== slug) : [...prev, slug];
    });
  }, []);

  const value = useMemo<StoreApi>(() => {
    const cartLines = cart
      .map((item) => ({ item, product: getProduct(item.slug, products) }))
      .filter((l): l is { item: CartItem; product: Product } => Boolean(l.product));
    return {
      cart,
      wishlist,
      cartOpen,
      searchOpen,
      toast,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted: (slug) => wishlist.includes(slug),
      setCartOpen,
      setSearchOpen,
      cartLines,
      cartCount: cartLines.reduce((n, l) => n + l.item.qty, 0),
      ready: hydrated,
    };
  }, [products, hydrated, cart, wishlist, cartOpen, searchOpen, toast, addToCart, updateQty, removeFromCart, clearCart, toggleWishlist]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}
