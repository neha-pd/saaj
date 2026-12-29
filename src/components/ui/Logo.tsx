import Image from "next/image";
import Link from "next/link";

/**
 * Official SAAJ roundel (unaltered) and the name. The roundel turns like a coin every few seconds:
 * the same artwork is on both faces, so the lady is never shown mirrored.
 * TODO(launch): replace /brand/saaj-logo.jpg (a 150px Instagram avatar) with the original logo file.
 */
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link href="/" aria-label="SAAJ, home" className="group flex items-center gap-2.5">
      <Coin className="size-10 lg:size-12" />
      <span className={`font-display text-[1.7rem] leading-none tracking-[0.06em] ${tone === "dark" ? "text-navy-800" : "text-white"}`}>SAAJ</span>
    </Link>
  );
}

export function Coin({ className = "size-10" }: { className?: string }) {
  const face = "absolute inset-0 rounded-full [backface-visibility:hidden]";
  return (
    <span className={`relative block shrink-0 [perspective:30rem] ${className}`}>
      <span className="absolute inset-0 block animate-coin [transform-style:preserve-3d] motion-reduce:animate-none">
        <Image src="/brand/saaj-logo.jpg" alt="" width={150} height={150} className={`${face} size-full`} />
        <Image src="/brand/saaj-logo.jpg" alt="" width={150} height={150} className={`${face} size-full [transform:rotateY(180deg)]`} />
      </span>
    </span>
  );
}
