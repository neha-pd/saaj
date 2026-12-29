"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { JoinForm } from "@/components/account/JoinForm";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { TrackParcel, type TrackingLink } from "@/components/ui/TrackParcel";
import { setMe, useAccount, type Me } from "@/lib/account";
import { formatPrice, whatsappLink } from "@/lib/format";
import { api, messageOf } from "@/lib/shop-api";

type CustomerOrder = {
  number: string; status: "new" | "confirmed" | "shipped" | "delivered" | "cancelled"; createdAt: string; firstName: string; city: string;
  items: { slug: string; name: string; colour: string; photo: string; qty: number; price: number | null }[];
  itemsTotal: number | null; shipping: number | null; discount: number; total: number | null; paid: number; due: number | null;
  payment: "price_needed" | "unpaid" | "part_paid" | "paid"; courier: string; tracking: string; trackingLink: TrackingLink; paymentNote: string;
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
      <p className="text-ink-soft">
        Order {order.number} · {day.format(new Date(order.createdAt))}
      </p>
      <h1 className="mt-2 text-4xl leading-tight md:text-5xl">{heading}</h1>

      {waiting && (
        <div className="mt-6 rounded-2xl bg-rose-50 p-5 md:p-7">
          <p className="text-lg leading-relaxed text-ink">{order.paymentNote}</p>
          <p className="mt-3 leading-relaxed text-ink-soft">Send us your order number on WhatsApp now and we&rsquo;ll reply sooner. Keep this page&rsquo;s link to check your order later.</p>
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
      {order.status === "shipped" && (
        <div className="mt-6 rounded-3xl bg-rose-50 p-5 md:p-8">
          <p className="text-xl leading-snug text-navy-800">Sent with {order.courier || "our courier"}</p>
          {order.tracking && <p className="mt-1 leading-relaxed text-ink-soft">Tracking number <strong className="font-medium break-words text-navy-800 select-all">{order.tracking}</strong></p>}
          <div className="mt-5 empty:hidden sm:max-w-sm"><TrackParcel courier={order.courier} tracking={order.tracking} link={order.trackingLink} className="btn-primary" label="Track your parcel" /></div>
        </div>
      )}

      {!cancelled && (
        <ol className="mt-10 grid grid-cols-4 gap-2" aria-label="Order progress">
          {steps.map((s) => (
            <li key={s.label} className={`border-t-[3px] pt-3 text-sm leading-snug sm:text-base ${s.done ? "border-rose-600 text-navy-800" : "border-sand-300 text-ink-soft"}`}>
              {s.label}
              <span className="sr-only">{s.done ? " (done)" : " (not yet)"}</span>
            </li>
          ))}
        </ol>
      )}

      <ul className="mt-10 divide-y divide-sand-300/70 border-y border-sand-300">
        {order.items.map((i) => (
          <li key={`${i.slug}-${i.colour}`} className="flex gap-4 py-4">
            <div className="relative h-27 w-18 shrink-0 overflow-hidden rounded-xl bg-ivory-200">{i.photo && <Image src={i.photo} alt="" fill sizes="72px" className="object-cover object-top" />}</div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-medium text-navy-800">{i.name}</p>
              <p className="mt-1 text-ink-soft">
                {i.colour && `${i.colour} · `}Quantity {i.qty}
              </p>
            </div>
            <p>{i.price == null ? "To be confirmed" : formatPrice(i.price * i.qty)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-5 ml-auto max-w-xs space-y-2">
        <Row label="Shipping" value={order.shipping == null ? "To be confirmed" : order.shipping === 0 ? "Free" : formatPrice(order.shipping)} />
        {order.discount > 0 && <Row label="Discount" value={`− ${formatPrice(order.discount)}`} />}
        <Row label="Total" value={order.total == null ? "To be confirmed" : formatPrice(order.total)} strong />
        {order.paid > 0 && <Row label="Paid" value={formatPrice(order.paid)} />}
        {order.payment === "part_paid" && !cancelled && <Row label="Still to pay" value={formatPrice(order.due)} strong />}
      </dl>
      <KeepOrder id={id} />
      <Link href="/shop" className="btn-outline mt-10">
        See all sarees
      </Link>
    </div>
  );
}

/** Guests can keep this order: its private link proves it is theirs. */
function KeepOrder({ id }: { id: string }) {
  const { me, status } = useAccount();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (status === "loading" || me?.orders.some((o) => o.id === id)) return null;
  const keep = () => api<Me>("me/orders", { body: { id } }).then(setMe, (e) => setProblem(messageOf(e)));
  return (
    <section className="mt-12 rounded-3xl bg-rose-50 p-5 md:p-9" aria-labelledby="keep-heading">
      <h2 id="keep-heading" className="text-[1.75rem] leading-tight">
        Keep this order <em className="text-rose-600">in your account</em>
      </h2>
      <p className="mt-2 max-w-lg leading-relaxed text-ink-soft">Track it any time, order faster next time, and get offers made for you.</p>
      {problem && <p role="alert" className="mt-3 text-rose-700">{problem}</p>}
      {me ? (
        <button type="button" className="btn-primary mt-5" onClick={() => void keep()}>
          Save it to my account
        </button>
      ) : open ? (
        <div className="mt-5 max-w-lg">
          <JoinForm onDone={() => void keep()} />
        </div>
      ) : (
        <button type="button" className="btn-primary mt-5" onClick={() => setOpen(true)}>
          Create my account
        </button>
      )}
    </section>
  );
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between ${strong ? "text-lg font-medium text-navy-800" : ""}`}>
    <dt className={strong ? "" : "text-ink-soft"}>{label}</dt>
    <dd>{value}</dd>
  </div>
);
