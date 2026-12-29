import type { Metadata } from "next";
import { Suspense } from "react";
import { Unsubscribe } from "@/components/account/Unsubscribe";
import { NeedsBackend } from "@/components/ui/NeedsBackend";

export const metadata: Metadata = { title: "Stop offers", robots: { index: false }, referrer: "no-referrer" };

export default function UnsubscribePage() {
  return (
    <NeedsBackend>
      <Suspense>
        <Unsubscribe />
      </Suspense>
    </NeedsBackend>
  );
}
