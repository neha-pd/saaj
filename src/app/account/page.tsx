import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPage } from "@/components/account/AccountPage";
import { NeedsBackend } from "@/components/ui/NeedsBackend";

export const metadata: Metadata = { title: "Your account", robots: { index: false }, referrer: "no-referrer-when-downgrade" };

export default function Account() {
  return (
    <NeedsBackend>
      <Suspense>
        <AccountPage />
      </Suspense>
    </NeedsBackend>
  );
}
