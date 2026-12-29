import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { CartContents } from "@/components/cart/CartContents";

export const metadata: Metadata = {
  title: "Your Bag",
  robots: { index: false },
};

export default function CartPage() {
  return (
    <>
      <PageHeader title="Your bag" />
      <div className="container-saaj flex flex-col pb-16 md:pb-24 lg:max-w-4xl">
        <CartContents />
      </div>
    </>
  );
}
