import Image from "next/image";
import Link from "next/link";

/** The official SAAJ roundel, unaltered (taken from SAAJ's own reel, 720 px), beside the name. */
export function Roundel({ className = "size-12", large = false }: { className?: string; large?: boolean }) {
  // The small file is enough below 100 px, even on sharp screens.
  return <Image src={large ? "/brand/saaj-logo.webp" : "/brand/saaj-logo-200.webp"} alt="" width={large ? 720 : 200} height={large ? 720 : 200} unoptimized className={`shrink-0 rounded-full ${className}`} />;
}

export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link href="/" aria-label="SAAJ, home" className="sj-brand">
      <Roundel className="size-9 min-[900px]:size-10" />
      <b className={tone === "dark" ? "text-navy-800" : "text-white"}>SAAJ</b>
    </Link>
  );
}
