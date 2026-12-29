import Link from "next/link";
import { site } from "@/lib/site";

/** "Shop by *colour*": one plain part, one italic word in the accent, and an optional link on the right. */
export function SectionHeading({ id, children, accent, intro, link, tone = "dark" }: { id?: string; children: React.ReactNode; accent?: string; intro?: string; link?: { href: string; label: string }; tone?: "dark" | "light" }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-6">
        <h2 id={id} className={`h-section ${tone === "light" ? "!text-white" : ""}`}>
          {children} {accent && <em className={tone === "light" ? "text-rose-200" : "text-rose-600"}>{accent}</em>}
        </h2>
        {link && (
          <Link href={link.href} className="link mb-1.5 shrink-0 text-base">
            {link.label}
          </Link>
        )}
      </div>
      {intro && <p className={`mt-3 max-w-xl leading-relaxed ${tone === "light" ? "text-white/80" : "text-ink-soft"}`}>{intro}</p>}
    </div>
  );
}

/** Inline marker for content that still needs real information from SAAJ. */
export function Placeholder({ children }: { children: React.ReactNode }) {
  if (!site.showPlaceholderNotes) return null;
  return <span className="placeholder-note">{children}</span>;
}
