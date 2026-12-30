import Link from "next/link";
import { site } from "@/lib/site";

/** A section's heading, with an optional link on the right. `accent` is only the end of the sentence, in the same letters. */
export function SectionHeading({ id, children, accent, intro, link, tone = "dark" }: { id?: string; children: React.ReactNode; accent?: string; intro?: string; link?: { href: string; label: string }; tone?: "dark" | "light" }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-6">
        <h2 id={id} className={tone === "light" ? "h-section !text-white" : "h-section"}>
          {children}
          {accent && ` ${accent}`}
        </h2>
        {link && (
          <Link href={link.href} className="link mb-1 flex min-h-11 shrink-0 items-end text-lg">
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
