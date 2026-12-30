import type { Metadata } from "next";
import { Suspense } from "react";
import { PosterMaker } from "@/components/poster/PosterMaker";
import { NeedsBackend } from "@/components/ui/NeedsBackend";

export const metadata: Metadata = { title: "Poster", robots: { index: false }, referrer: "no-referrer" };

export default function Poster() {
  return (
    <NeedsBackend>
      <Suspense>
        <PosterMaker />
      </Suspense>
    </NeedsBackend>
  );
}
