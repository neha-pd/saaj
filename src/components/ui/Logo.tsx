import Image from "next/image";
import Link from "next/link";

/**
 * Official SAAJ roundel (unaltered) and the name.
 * TODO(launch): replace /brand/saaj-logo.jpg (a 150px Instagram avatar) with the original logo file.
 */
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link href="/" aria-label="SAAJ, home" className="flex items-center gap-2.5">
      <Image src="/brand/saaj-logo.jpg" alt="" width={150} height={150} className="size-10 rounded-full lg:size-11" />
      <span className={`font-display text-[1.7rem] leading-none tracking-[0.06em] ${tone === "dark" ? "text-navy-800" : "text-white"}`}>SAAJ</span>
    </Link>
  );
}
