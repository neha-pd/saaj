"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { PICTURES, useSiteContent, type PictureSlot } from "@/lib/site-content";

/** A picture the team can change in the dashboard. */
export function SitePicture({ slot, alt = "", ...rest }: { slot: PictureSlot; alt?: string; sizes: string; className?: string; style?: CSSProperties; priority?: boolean }) {
  const own = useSiteContent().pictures[slot];
  return <Image src={own ?? PICTURES[slot]} alt={own ? "" : alt} fill {...rest} />;
}
