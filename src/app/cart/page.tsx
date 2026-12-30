import type { Metadata } from "next";
import { CartContents } from "@/components/cart/CartContents";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = {
  title: "Your Bag",
  robots: { index: false },
};

export default function CartPage() {
  return (
    <>
      <PageHeader title="Your bag" />
      <div className="container-saaj min-h-[50vh] pb-[clamp(70px,9vw,120px)]">
        <CartContents page />
      </div>
    </>
  );
}
