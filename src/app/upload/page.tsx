import type { Metadata } from "next";
import { Suspense } from "react";
import { NeedsBackend } from "@/components/ui/NeedsBackend";
import { UploadPage } from "@/components/upload/UploadPage";

export const metadata: Metadata = { title: "Add photos", robots: { index: false }, referrer: "no-referrer" };

export default function Upload() {
  return (
    <NeedsBackend>
      <Suspense>
        <UploadPage />
      </Suspense>
    </NeedsBackend>
  );
}
