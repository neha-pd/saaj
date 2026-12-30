"use client";

import { useStore } from "@/components/store/StoreProvider";
import { HeartIcon } from "@/components/ui/Icons";

/** The heart. On its own it sits on a photo or beside "Add to bag"; `withLabel` makes it a full button. */
export function WishlistButton({ slug, name, className = "", withLabel = false }: { slug: string; name: string; className?: string; withLabel?: boolean }) {
  const { isWishlisted, toggleWishlist } = useStore();
  const saved = isWishlisted(slug);
  return (
    <button type="button" onClick={() => toggleWishlist(slug)} aria-pressed={saved} aria-label={withLabel ? undefined : saved ? `Take ${name} out of saved` : `Save ${name}`} className={`${withLabel ? "btn-outline" : "sj-save"} ${className}`}>
      <HeartIcon size={withLabel ? 20 : 22} filled={saved} />
      {withLabel && (saved ? "Saved" : "Save for later")}
    </button>
  );
}
