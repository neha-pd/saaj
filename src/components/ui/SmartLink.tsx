import Link from "next/link";
import type { ComponentProps } from "react";
import { isOutside } from "@/lib/site-content";

/** A link typed by the team: our own page, or another website in a new tab. */
export const SmartLink = ({ href, ...props }: { href: string } & Omit<ComponentProps<"a">, "href">) =>
  isOutside(href) ? <a href={href} target="_blank" rel="noopener noreferrer" {...props} /> : <Link href={href} {...props} />;
