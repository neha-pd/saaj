"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { formatPrice, whatsappLink } from "@/lib/format";
import { STATES } from "@/lib/india";
import { refreshCatalogue, useCatalogue } from "@/lib/live-catalogue";
import { ApiError, api, messageOf } from "@/lib/shop-api";
import { site } from "@/lib/site";

type Fields = "name" | "phone" | "email" | "address" | "city" | "state" | "pincode";
type Errors = Partial<Record<Fields, string>>;

function check(f: Record<Fields, string>): Errors {
  const e: Errors = {};
  if (f.name.length < 2) e.name = "Enter your full name.";
  if (!/^(?:0091|91|0)?[6-9]\d{9}$/.test(f.phone.replace(/\D/g, ""))) e.phone = "Enter a 10-digit Indian mobile number.";
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Check the email address.";
  if (f.address.length < 8) e.address = "Enter your house, street and area.";
  if (f.city.length < 2) e.city = "Enter your city or town.";
  if (!f.state) e.state = "Choose your state.";
  if (!/^[1-9]\d{5}$/.test(f.pincode)) e.pincode = "Enter the 6-digit PIN code.";
  return e;
}

export function Checkout() {
  const { cartLines, clearCart, ready } = useStore();
  const { status, ordersOpen } = useCatalogue();
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "placed">("idle");
  // The same key for every try of this order, so a double tap or a retry can't order twice.
  const key = useRef<string | null>(null);
  const problemBox = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (problem) problemBox.current?.focus();
  }, [problem]);

  if (!ready || status === "loading" || state === "placed") {
    return (
      <p className="container-saaj min-h-[40vh] pb-24 text-center text-ink-soft" role="status">
        {state === "placed" ? "Order placed. Opening your order…" : "Opening your bag…"}
      </p>
    );
  }

  if (!cartLines.length) {
    return (
      <div className="container-saaj min-h-[40vh] pb-24 text-center">
        <p className="text-ink-soft">Your bag is empty.</p>
        <Link href="/shop" className="btn-primary mt-8">
          Explore the collection
        </Link>
      </div>
    );
  }

  const total = cartLines.every((l) => l.product.price != null) ? cartLines.reduce((sum, l) => sum + l.product.price! * l.item.qty, 0) : null;
  const short = cartLines.some((l) => l.product.left != null && l.item.qty > l.product.left);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    const f = { name: get("name"), phone: get("phone"), email: get("email"), address: get("address"), city: get("city"), state: get("state"), pincode: get("pincode") };
    const found = check(f);
    setErrors(found);
    setProblem(null);
    const first = Object.keys(found)[0];
    if (first) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setState("sending");
    key.current ??= crypto.randomUUID();
    try {
      const order = await api<{ id: string }>("orders", {
        body: {
          ...f, note: get("note"), key: key.current, expectedTotal: total,
          items: cartLines.map((l) => ({ slug: l.item.slug, ...(l.item.colour && { colour: l.item.colour }), qty: l.item.qty })),
        },
      });
      setState("placed");
      clearCart();
      router.push(`/order?id=${order.id}`);
    } catch (failed) {
      setState("idle");
      setProblem(messageOf(failed));
      // Prices or stock moved: show the new ones and treat the next try as a new order.
      if (failed instanceof ApiError && failed.status === 409) {
        key.current = null;
        void refreshCatalogue();
      }
    }
  }

  const field = (name: Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, optional = false) => (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm text-navy-800">
        {label} {optional && <span className="text-ink-soft">(optional)</span>}
      </label>
      <input id={name} name={name} className="field min-h-12 text-base" aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-error` : undefined} {...props} />
      {errors[name] && <FieldError id={`${name}-error`}>{errors[name]}</FieldError>}
    </div>
  );

  return (
    <div className="container-saaj grid gap-10 pb-24 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
      <form onSubmit={submit} noValidate className="order-2 space-y-5 lg:order-1">
        <h2 className="text-2xl">Where should we send it?</h2>
        {field("name", "Full name", { autoComplete: "name" })}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("phone", "WhatsApp number", { type: "tel", inputMode: "tel", autoComplete: "tel" })}
          {field("email", "Email", { type: "email", autoComplete: "email" }, true)}
        </div>
        <div>
          <label htmlFor="address" className="mb-1.5 block text-sm text-navy-800">
            House, street and area
          </label>
          <textarea id="address" name="address" rows={3} autoComplete="street-address" className="field resize-y text-base" aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "address-error" : undefined} />
          {errors.address && <FieldError id="address-error">{errors.address}</FieldError>}
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {field("pincode", "PIN code", { inputMode: "numeric", autoComplete: "postal-code", maxLength: 6 })}
          {field("city", "City or town", { autoComplete: "address-level2" })}
          <div>
            <label htmlFor="state" className="mb-1.5 block text-sm text-navy-800">
              State
            </label>
            <select id="state" name="state" defaultValue="" autoComplete="address-level1" className="field min-h-12 text-base" aria-invalid={Boolean(errors.state)} aria-describedby={errors.state ? "state-error" : undefined}>
              <option value="" disabled>
                Choose
              </option>
              {STATES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            {errors.state && <FieldError id="state-error">{errors.state}</FieldError>}
          </div>
        </div>
        <div>
          <label htmlFor="note" className="mb-1.5 block text-sm text-navy-800">
            Anything we should know? <span className="text-ink-soft">(optional)</span>
          </label>
          <textarea id="note" name="note" rows={2} maxLength={600} className="field resize-y text-base" />
        </div>

        {problem && (
          <p ref={problemBox} tabIndex={-1} role="alert" className="border border-rose-600/40 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {problem}
          </p>
        )}

        {ordersOpen ? (
          <>
            <button type="submit" className="btn-primary w-full" disabled={state === "sending" || short}>
              {state === "sending" ? "Placing your order…" : short ? "Check your bag first" : "Place order"}
            </button>
            <p className="text-sm leading-relaxed text-ink-soft">
              You don&rsquo;t pay on this page. We message you on WhatsApp with the final total and how to pay. All sales are final, and orders are packed after payment.{" "}
              <Link href="/shipping-returns" className="text-navy-800 underline underline-offset-4">
                Shipping &amp; returns
              </Link>{" "}
              ·{" "}
              <Link href="/privacy-policy" className="text-navy-800 underline underline-offset-4">
                How we use your details
              </Link>
            </p>
          </>
        ) : (
          <div className="border border-sand-300 bg-ivory-100 p-5 text-sm text-ink-soft">
            <p>We&rsquo;ve paused website orders for now. Message us and we&rsquo;ll help you directly.</p>
            <a href={whatsappLink(`Hello ${site.name}! I'd like to order: ${cartLines.map((l) => l.product.name).join(", ")}`)} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-4">
              Message us on WhatsApp
            </a>
          </div>
        )}
      </form>

      <aside className="order-1 self-start border border-sand-300 bg-white p-6 lg:sticky lg:top-28 lg:order-2" aria-labelledby="summary-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="summary-heading" className="text-2xl">
            Your order
          </h2>
          <Link href="/cart" className="text-sm text-navy-800 underline underline-offset-4">
            Change
          </Link>
        </div>
        <ul className="mt-4 divide-y divide-sand-300/70">
          {cartLines.map(({ item, product }) => (
            <li key={`${item.slug}-${item.colour ?? ""}`} className="flex gap-4 py-4">
              <div className="relative h-20 w-15 shrink-0 overflow-hidden bg-ivory-200">
                {product.images[0] && <Image src={product.images[0].src} alt="" fill sizes="60px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-navy-800">{product.name}</p>
                <p className="mt-1 text-ink-soft">Quantity {item.qty}</p>
                {product.left != null && item.qty > product.left && <p className="mt-1 text-rose-700">{product.left === 0 ? "Sold out. Please remove it." : `Only ${product.left} left.`}</p>}
              </div>
              <p className="text-sm">{product.price == null ? "On request" : formatPrice(product.price * item.qty)}</p>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-sand-300 pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Shipping</dt>
            <dd>We&rsquo;ll confirm with you</dd>
          </div>
          <div className="flex items-baseline justify-between text-base">
            <dt className="text-navy-800">Sarees total</dt>
            <dd className="font-medium">{total == null ? "We’ll confirm with you" : formatPrice(total)}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

const FieldError = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <p id={id} className="mt-1.5 text-sm text-rose-700" role="alert">
    {children}
  </p>
);
