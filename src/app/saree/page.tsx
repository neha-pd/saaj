import type { Metadata } from "next";
import { NeedsBackend } from "@/components/ui/NeedsBackend";
import { NewSaree } from "@/components/product/NewSaree";

export const metadata: Metadata = { title: "Saree", robots: { index: false }, openGraph: { title: "Saree" }, alternates: { canonical: "/saree" } };

/** Blank saree page. The server sends it for /products/<slug> when a saree was added after the last build. */
export default function SareePage() {
  return (
    <NeedsBackend>
      <NewSaree />
    </NeedsBackend>
  );
}
