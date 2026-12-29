"use client";

import Link from "next/link";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useAccount } from "@/lib/account";
import { useCatalogue } from "@/lib/live-catalogue";
import { SHOP_ON } from "@/lib/shop-api";

/** Asks visitors to join. Someone who already has is thanked with their own offers instead. */
export function JoinUs() {
  const { me } = useAccount();
  const welcome = useCatalogue().offers[0];
  if (!SHOP_ON) return null;
  return (
    <section className="bg-rose-50 py-14 md:py-20" aria-labelledby="join-heading">
      <div className="container-saaj flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <SectionHeading id="join-heading" accent={me ? me.name.split(" ")[0] || "again" : "SAAJ"}>
            {me ? "Good to see you," : "Join"}
          </SectionHeading>
          <p className="mt-3 max-w-lg text-lg leading-relaxed text-ink-soft">
            {me
              ? me.offers[0] ? `${me.offers[0].title}. Use ${me.offers[0].code} when you order.` : "Your orders, address and offers are in your account."
              : `Track your orders, see any saree on you, and get offers made for you.${welcome ? ` Start with ${welcome.title.charAt(0).toLowerCase()}${welcome.title.slice(1)}.` : ""}`}
          </p>
        </div>
        <Link href="/account" className="btn-primary shrink-0">
          {me ? "Open my account" : "Create my account"}
        </Link>
      </div>
    </section>
  );
}
