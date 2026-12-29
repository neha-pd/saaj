import Link from "next/link";
import { SHOP_ON } from "@/lib/shop-api";

/** Pages that only make sense with SAAJ's backend. On the plain catalogue build they point to the shop. */
export function NeedsBackend({ children }: { children: React.ReactNode }) {
  if (SHOP_ON) return children;
  return (
    <div className="container-saaj grid min-h-[50vh] place-items-center py-20 text-center">
      <div>
        <h1 className="text-4xl">This page isn&rsquo;t available here</h1>
        <Link href="/shop" className="btn-primary mt-8">
          See all sarees
        </Link>
      </div>
    </div>
  );
}
