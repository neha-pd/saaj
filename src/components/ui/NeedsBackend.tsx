import Link from "next/link";
import { SHOP_ON } from "@/lib/shop-api";

/** Pages that only make sense with SAAJ's backend. On the plain catalogue build they point to the shop. */
export function NeedsBackend({ children }: { children: React.ReactNode }) {
  if (SHOP_ON) return children;
  return (
    <div className="container-saaj min-h-[55vh] pt-14 pb-24 md:pt-24">
      <h1 className="max-w-2xl text-[2.25rem] md:text-[3.5rem]">This page isn&rsquo;t available here</h1>
      <Link href="/shop" className="btn-primary mt-8">
        See all sarees
      </Link>
    </div>
  );
}
