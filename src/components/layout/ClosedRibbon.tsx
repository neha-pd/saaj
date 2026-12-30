"use client";

import Link from "next/link";
import { useCatalogue } from "@/lib/live-catalogue";

/** While the shop is closed: tells the team that only they see it, and a visitor who was already here that orders are paused. */
export function ClosedRibbon() {
  const { closed } = useCatalogue();
  if (!closed) return null;
  return (
    <p role="status" className="bg-sun px-(--pad) pt-2.5 pb-2 text-center leading-snug font-semibold text-navy-950">
      {closed.team ? (
        <>
          The shop is closed for visitors. Only your team sees this.{" "}
          <Link href="/dashboard/?tab=settings" className="underline underline-offset-4">Open it again</Link>
        </>
      ) : (
        "The shop is closed for a little while. You can look around, but orders are paused."
      )}
    </p>
  );
}
