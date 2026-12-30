import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { NeedsBackend } from "@/components/ui/NeedsBackend";

export const metadata: Metadata = { title: { absolute: "SAAJ dashboard" }, robots: { index: false } };

export default function DashboardPage() {
  return (
    <NeedsBackend>
      <Suspense>
        <Dashboard />
      </Suspense>
    </NeedsBackend>
  );
}
