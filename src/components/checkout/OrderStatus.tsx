"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { formatPrice, whatsappLink } from "@/lib/format";
import { api, messageOf } from "@/lib/shop-api";

type CustomerOrder = {
  number: string; status: "new" | "confirmed" | "shipped" | "delivered" | "cancelled"; createdAt: string; firstName: string; city: string;
  items: { slug: string; name: string; colour: string; photo: string; qty: number; price: number | null }[];
  itemsTotal: number | null; shipping: number | null; discount: number; total: number | null; paid: number; due: number | null;
  payment: "price_needed" | "unpaid" | "part_paid" | "paid"; courier: string; tracking: string; paymentNote: string;
};

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" });

export function OrderStatus() {
  const id = useSearchParams().get("id") ?? "";
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    api<CustomerOrder>(`orders/${encodeURIComponent(id)}`, { signal: stop.signal })
      .then(setOrder)
      .catch((e) => stop.signal.aborted || setProblem(messageOf(e)));
    return () => stop.abort();
  }, [id]);

  if (problem) {
    return (
      <div className="container-saaj min-h-[50vh] py-20 text-center">
        <h1 className="text-4xl">We couldn&rsquo;t open this order</h1>
        <p className="mt-4 text-ink-soft">{problem} If you placed an order, message us and we&rsquo;ll find it.</p>
        <a href={whatsappLink("Hello SAAJ! I can't open my order page.")} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-8">
          <WhatsAppIcon size={18} /> Message us
        </a>
      </div>
    );
  }
  if (!order) {
    return (
      <p className="container-saaj min-h-[50vh] py-20 text-center text-ink-soft" role="status">
        Opening your order…
      </p>
    );
  }

  const cancelled = order.status === "cancelled";
  const steps = [
    { label: "Order placed", done: true },
    { label: "Payment received", done: order.payment === "paid" },
    { label: "Shipped", done: order.status === "shipped" || order.status === "delivered" },
    { label: "Delivered", done: order.status === "delivered" },
  ];
  const heading = {
    new: `Thank you, ${order.firstName}`,
    confirmed: "Your order is confirmed",
    shipped: "Your saree is on its way",
    delivered: "Delivered. We hope you love it",
    cancelled: "This order was cancelled",
  }[order.status];
  const waiting = !cancelled && order.payment !== "paid";

  return (
    <div className="container-saaj max-w-3xl pt-10 pb-24 md:pt-14">
      <p className="text-sm text-ink-soft">
        Order {order.number} · {day.format(new Date(order.createdAt))}
      </p>
      <h1 className="mt-2 text-4xl leading-tight md:text-5xl">{heading}</h1>

      {waiting && (
        <div className="mt-6 border border-sand-300 bg-white p-6">
          <p className="leading-relaxed text-ink">{order.paymentNote}</p>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">Send us your order number on WhatsApp now and we&rsquo;ll reply sooner. Keep this page&rsquo;s link to check your order later.</p>
          <a
            href={whatsappLink(`Hello SAAJ! I've just placed order ${order.number} on your website:\n${order.items.map((i) => `• ${i.name} × ${i.qty}`).join("\n")}\n\nPlease share the final total and how to pay.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-whatsapp mt-5 w-full sm:w-auto"
          >
            <WhatsAppIcon size={18} /> Send order {order.number}
          </a>
        </div>
      )}
      {order.tracking && (
        <p className="mt-6 border border-sand-300 bg-white p-6 text-sm">
          Sent with <strong className="font-medium">{order.courier || "our courier"}</strong>. Tracking number: <strong className="font-medium select-all">{order.tracking}</strong>
        </p>
      )}

      {!cancelled && (
        <ol className="mt-10 grid grid-cols-4 gap-2" aria-label="Order progress">
          {steps.map((s) => (
            <li key={s.label} className={`border-t-2 pt-3 text-xs leading-snug sm:text-sm ${s.done ? "border-navy-800 text-navy-800" : "border-sand-300 text-ink-soft"}`}>
              {s.label}
              <span className="sr-only">{s.done ? " (done)" : " (not yet)"}</span>
            </li>
          ))}
        </ol>
      )}

      <ul className="mt-10 divide-y divide-sand-300/70 border-y border-sand-300">
        {order.items.map((i) => (
          <li key={`${i.slug}-${i.colour}`} className="flex gap-4 py-4">
            <div className="relative h-24 w-18 shrink-0 overflow-hidden bg-ivory-200">{i.photo && <Image src={i.photo} alt="" fill sizes="72px" className="object-cover" />}</div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl text-navy-800">{i.name}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {i.colour && `${i.colour} · `}Quantity {i.qty}
              </p>
            </div>
            <p className="text-sm">{i.price == null ? "To be confirmed" : formatPrice(i.price * i.qty)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-5 ml-auto max-w-xs space-y-2 text-sm">
        <Row label="Shipping" value={order.shipping == null ? "To be confirmed" : order.shipping === 0 ? "Free" : formatPrice(order.shipping)} />
        {order.discount > 0 && <Row label="Discount" value={`− ${formatPrice(order.discount)}`} />}
        <Row label="Total" value={order.total == null ? "To be confirmed" : formatPrice(order.total)} strong />
        {order.paid > 0 && <Row label="Paid" value={formatPrice(order.paid)} />}
        {order.payment === "part_paid" && !cancelled && <Row label="Still to pay" value={formatPrice(order.due)} strong />}
      </dl>
      <Link href="/shop" className="btn-outline mt-12">
        Keep browsing
      </Link>
    </div>
  );
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between ${strong ? "text-base font-medium text-navy-800" : ""}`}>
    <dt className={strong ? "" : "text-ink-soft"}>{label}</dt>
    <dd>{value}</dd>
  </div>
);
