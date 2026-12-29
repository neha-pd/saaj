"use client";

import { useStore } from "@/components/store/StoreProvider";
import { HeartIcon } from "@/components/ui/Icons";

export function WishlistButton({
  slug,
  name,
  className = "",
  withLabel = false,
}: {
  slug: string;
  name: string;
  className?: string;
  withLabel?: boolean;
}) {
  const { isWishlisted, toggleWishlist } = useStore();
  const active = isWishlisted(slug);

  if (withLabel) {
    return (
      <button
        type="button"
        onClick={() => toggleWishlist(slug)}
        aria-pressed={active}
        className={`btn-outline ${className}`}
      >
        <HeartIcon size={18} filled={active} className={active ? "text-rose-600" : ""} />
        {active ? "Saved" : "Save for later"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => toggleWishlist(slug)}
      aria-pressed={active}
      aria-label={active ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      className={`z-10 grid size-11 place-items-center rounded-full text-navy-800 transition-colors before:absolute before:inset-1 before:-z-10 before:rounded-full before:bg-white hover:text-rose-600 ${className}`}
    >
      <HeartIcon size={20} filled={active} className={active ? "text-rose-600" : ""} />
    </button>
  );
}
