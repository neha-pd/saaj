import type { Metadata } from "next";
import { Checkout } from "@/components/checkout/Checkout";
import { NeedsBackend } from "@/components/ui/NeedsBackend";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Place your order", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <NeedsBackend>
      <PageHeader title={<>Place your <em className="text-rose-600">order</em></>} />
      <Checkout />
    </NeedsBackend>
  );
}
