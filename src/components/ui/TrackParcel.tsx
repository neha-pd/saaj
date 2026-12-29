"use client";

import { useState } from "react";

export type TrackingLink = { url: string; exact: boolean } | null;

/**
 * Opens the courier's page for a parcel. Some couriers can't be opened on one parcel and ask for the
 * number, so for those the tap copies the number first: the customer only has to paste it.
 */
export function TrackParcel({ courier, tracking, link, className, label = "Track parcel" }: { courier: string; tracking: string; link: TrackingLink; className: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  if (!link) return null;
  return (
    <span className="grid gap-2">
      <a href={link.url} target="_blank" rel="noopener noreferrer" className={className} onClick={() => !link.exact && void navigator.clipboard?.writeText(tracking).then(() => setCopied(true), () => {})}>
        {label}
      </a>
      {!link.exact && (
        <span className="text-[0.95rem] text-ink-soft" aria-live="polite">
          {copied ? `Number copied. Paste it on ${courier}'s page.` : `This copies the number and opens ${courier}'s page. Paste it there.`}
        </span>
      )}
    </span>
  );
}
