import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderStatus } from "@/components/checkout/OrderStatus";
import { NeedsBackend } from "@/components/ui/NeedsBackend";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };

export default function OrderPage() {
  return (
    <NeedsBackend>
      <Suspense>
        <OrderStatus />
      </Suspense>
    </NeedsBackend>
  );
}
