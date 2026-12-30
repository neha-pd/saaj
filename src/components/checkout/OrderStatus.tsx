"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { JoinForm } from "@/components/account/JoinForm";
import { ProductLink } from "@/components/product/ProductBits";
import { ProductCard } from "@/components/product/ProductCard";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { TrackParcel, type TrackingLink } from "@/components/ui/TrackParcel";
import { setMe, useAccount, type Me } from "@/lib/account";
import { formatPrice, whatsappLink } from "@/lib/format";
import { useCatalogue } from "@/lib/live-catalogue";
import { api, messageOf } from "@/lib/shop-api";

type CustomerOrder = {
  number: string;
  status: "new" | "confirmed" | "shipped" | "delivered" | "cancelled";
  createdAt: string;
  firstName: string;
  city: string;
  items: { slug: string; name: string; colour: string; photo: string; qty: number; price: number | null }[];
  itemsTotal: number | null;
  shipping: number | null;
  discount: number;
  total: number | null;
  paid: number;
  due: number | null;
  payment: "price_needed" | "unpaid" | "part_paid" | "paid";
  courier: string;
  tracking: string;
  trackingLink: TrackingLink;
  paymentNote: string;
};

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" });

export function OrderStatus() {
  const id = useSearchParams().get("id") ?? "";
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { products } = useCatalogue();

  useEffect(() => {
    const stop = new AbortController();
    api<CustomerOrder>(`orders/${encodeURIComponent(id)}`, { signal: stop.signal })
      .then(setOrder)
      .catch((e) => stop.signal.aborted || setProblem(messageOf(e)));
    return () => stop.abort();
  }, [id]);

  if (problem) {
    return (
      <div className="container-saaj min-h-[55vh] pt-14 pb-24 md:pt-24">
        <h1 className="max-w-2xl text-[2.25rem] md:text-[3.5rem]">We couldn&rsquo;t open this order</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft">{problem} If you placed an order, message us and we&rsquo;ll find it.</p>
        <a href={whatsappLink("Hello SAAJ! I can't open my order page.")} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-8">
          <WhatsAppIcon size={18} /> Message us
        </a>
      </div>
    );
  }
  if (!order) {
    return (
      <p className="container-saaj min-h-[55vh] py-20 text-lg text-ink-soft" role="status">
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
    new: `Order placed. Thank you, ${order.firstName}!`,
    confirmed: "Your order is confirmed",
    shipped: "Your saree is on its way",
    delivered: "Delivered. We hope you love it",
    cancelled: "This order was cancelled",
  }[order.status];
  const waiting = !cancelled && order.payment !== "paid";
  const still = (slug: string) => products.some((p) => p.slug === slug && p.left !== 0);
  const more = [...products].filter((p) => p.left !== 0 && !order.items.some((i) => i.slug === p.slug)).sort((a, b) => a.listedOrder - b.listedOrder).slice(0, 4);

  return (
    <div className="container-saaj grid gap-x-[clamp(40px,6vw,96px)] pt-8 pb-[clamp(70px,9vw,120px)] md:pt-12 lg:grid-cols-[1.35fr_1fr]">
      <div>
        <p className="text-lg font-semibold text-ink-soft">
          Order {order.number}, {day.format(new Date(order.createdAt))}
        </p>
        <h1 className="mt-1 text-[2.25rem] md:text-[clamp(2.75rem,4vw,4rem)]">{heading}</h1>

        {waiting && (
          <div className="mt-7 rounded-lg bg-sun p-5 md:p-7">
            <p className="text-xl leading-snug font-semibold">{order.paymentNote}</p>
            <p className="mt-3 max-w-2xl leading-relaxed">Send us your order number on WhatsApp now and we&rsquo;ll reply sooner. Keep this page&rsquo;s link to check your order later.</p>
            <a
              href={whatsappLink(`Hello SAAJ! I've just placed order ${order.number} on your website:\n${order.items.map((i) => `${i.qty} × ${i.name}`).join("\n")}\n\nPlease share the final total and how to pay.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary mt-5 w-full sm:w-auto"
            >
              <WhatsAppIcon size={18} /> Send order {order.number}
            </a>
          </div>
        )}
        {order.status === "shipped" && (
          <div className="mt-7 rounded-lg bg-mint p-5 md:p-7">
            <p className="text-xl leading-snug font-semibold">Sent with {order.courier || "our courier"}</p>
            {order.tracking && (
              <p className="mt-1 leading-relaxed">
                Tracking number <strong className="font-bold break-words select-all">{order.tracking}</strong>
              </p>
            )}
            <div className="mt-5 empty:hidden sm:max-w-sm">
              <TrackParcel courier={order.courier} tracking={order.tracking} link={order.trackingLink} className="btn-primary" label="Track your parcel" />
            </div>
          </div>
        )}

        {cancelled && (
          <div className="mt-6">
            <p className="max-w-xl text-xl leading-relaxed">
              {order.paid > 0 ? `You had paid ${formatPrice(order.paid)}. Message us and we'll settle it with you.` : "There is nothing to pay. If you still want the saree, or didn't expect this, just ask us."}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href={whatsappLink(`Hello SAAJ! I have a question about my cancelled order ${order.number}.`)} target="_blank" rel="noopener noreferrer" className="btn-primary">
                <WhatsAppIcon size={18} /> Ask about this order
              </a>
              {order.items.length === 1 && still(order.items[0].slug) && (
                <ProductLink slug={order.items[0].slug} className="link min-h-11 content-center text-lg">
                  See this saree again
                </ProductLink>
              )}
            </div>
          </div>
        )}

        {!cancelled && (
          <ol className="mt-10 grid grid-cols-4 gap-2" aria-label="Order progress">
            {steps.map((s) => (
              <li key={s.label} className={`border-t-[6px] pt-3 leading-tight font-semibold ${s.done ? "border-rose-600" : "border-sand-300 text-ink-soft"}`}>
                {s.label}
                <span className="sr-only">{s.done ? " (done)" : " (not yet)"}</span>
              </li>
            ))}
          </ol>
        )}

        {!cancelled && <KeepOrder id={id} />}
      </div>

      <aside aria-label="What you ordered" className="mt-10 self-start rounded-lg bg-ivory-100 p-5 md:p-7 lg:sticky lg:top-36 lg:mt-0">
        <ul className="divide-y divide-sand-300">
          {order.items.map((i) => (
            <li key={`${i.slug}-${i.colour}`} className="flex gap-4 py-4 first:pt-0">
              <div className="relative h-27 w-18 shrink-0 overflow-hidden rounded-md bg-ivory-200">{i.photo && <Image src={i.photo} alt="" fill sizes="72px" className="object-cover object-top" />}</div>
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-tight font-semibold text-navy-800">{i.name}</p>
                <p className="mt-1 text-ink-soft">
                  {i.colour && `${i.colour}, `}quantity {i.qty}
                </p>
              </div>
              <p className="font-bold">{i.price == null ? "To be confirmed" : formatPrice(i.price * i.qty)}</p>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-sand-300 pt-4">
          <Row label="Delivery" value={order.shipping == null ? "To be confirmed" : order.shipping === 0 ? "Free" : formatPrice(order.shipping)} />
          {order.discount > 0 && <Row label="Discount" value={`− ${formatPrice(order.discount)}`} />}
          <Row label="Total" value={order.total == null ? "To be confirmed" : formatPrice(order.total)} strong />
          {order.paid > 0 && <Row label="Paid" value={formatPrice(order.paid)} />}
          {order.payment === "part_paid" && !cancelled && <Row label="Still to pay" value={formatPrice(order.due)} strong />}
        </dl>
        <Link href="/shop" className="btn-outline mt-6 w-full">
          See all sarees
        </Link>
      </aside>

      {(cancelled || order.status === "delivered") && more.length > 0 && (
        <section aria-labelledby="more-heading" className="mt-[clamp(48px,6vw,84px)] lg:col-span-2">
          <h2 id="more-heading" className="text-[1.75rem] md:text-[2.25rem]">
            {cancelled ? "Other sarees you can have" : "You may also like"}
          </h2>
          <div className="sj-grid sj-four mt-6">
            {more.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      )}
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
    <section className="mt-10 rounded-lg bg-blush p-5 md:p-7" aria-labelledby="keep-heading">
      <h2 id="keep-heading" className="text-[1.75rem]">
        Keep this order in your account
      </h2>
      <p className="mt-2 max-w-lg leading-relaxed">Track it any time, order faster next time, and get offers made for you.</p>
      {problem && (
        <p role="alert" className="field-error">
          {problem}
        </p>
      )}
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
  <div className={`flex justify-between ${strong ? "text-xl font-bold text-navy-800" : ""}`}>
    <dt className={strong ? "" : "text-ink-soft"}>{label}</dt>
    <dd>{value}</dd>
  </div>
);
