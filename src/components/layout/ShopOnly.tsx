"use client";

import { usePathname } from "next/navigation";

/** Shop furniture (header, footer, bag…) that staff pages don't need. */
export function ShopOnly({ children }: { children: React.ReactNode }) {
  return /^\/(dashboard|upload|poster|closed)\b/.test(usePathname()) ? null : children;
}
