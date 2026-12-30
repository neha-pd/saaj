"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { formatPrice, whatsappLink } from "@/lib/format";
import { refreshMe, useAccount } from "@/lib/account";
import { STATES } from "@/lib/india";
import { refreshCatalogue, useCatalogue } from "@/lib/live-catalogue";
import { ApiError, api, messageOf } from "@/lib/shop-api";
import { site } from "@/lib/site";
import { saveCode, savedCode } from "@/lib/voucher";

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
  const { status, ordersOpen, offers: open } = useCatalogue();
  const { me, status: account } = useAccount();
  const [offer, setOffer] = useState<{ code: string; title: string; discount: number } | null>(null);
  // A code from a voucher's link is already filled in.
  const [code, setCode] = useState(() => (typeof window === "undefined" ? "" : savedCode()));
  /** The code the shop refused, so it doesn't stand in the way of the order. */
  const [refused, setRefused] = useState("");
  const [offerProblem, setOfferProblem] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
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

  if (!ready || status === "loading" || account === "loading" || state === "placed") {
    return (
      <p className="container-saaj min-h-[50vh] pb-24 text-lg text-ink-soft" role="status">
        {state === "placed" ? "Order placed. Opening your order…" : "Opening your bag…"}
      </p>
    );
  }

  if (!cartLines.length) {
    return (
      <div className="container-saaj min-h-[50vh] pb-24">
        <p className="text-lg text-ink-soft">Your bag is empty. Add a saree first, then come back to order.</p>
        <Link href="/shop" className="btn-primary mt-8">
          See all sarees
        </Link>
      </div>
    );
  }

  const sarees = cartLines.every((l) => l.product.price != null) ? cartLines.reduce((sum, l) => sum + l.product.price! * l.item.qty, 0) : null;
  const total = sarees == null ? null : sarees - (offer?.discount ?? 0);
  const offers = [...(me?.offers ?? []), ...open].filter((o, i, all) => all.findIndex((x) => x.code === o.code) === i);

  /** `quietly`: nobody pressed "Use", so nothing jumps and a missing number isn't complained about. */
  async function applyCode(typed: string, quietly = false) {
    setOfferProblem(null);
    setCode(typed);
    try {
      const phone = String(new FormData(form.current!).get("phone") ?? "");
      const found = await api<{ code: string; title: string; discount: number; needsPhone: boolean }>("offer-check", { body: { code: typed, itemsTotal: sarees, phone } });
      if (found.needsPhone) {
        if (quietly) return false;
        setOfferProblem("Enter your WhatsApp number first, then use this code.");
        form.current?.querySelector<HTMLElement>('[name="phone"]')?.focus();
        return false;
      }
      setOffer(found);
      return true;
    } catch (e) {
      setRefused(typed);
      setOffer(null);
      setOfferProblem(messageOf(e));
      return false;
    }
  }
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
    // A code that was typed but never used: put it in first, and let them see the new total.
    if (code && !offer && refused !== code && sarees != null) {
      setState("sending");
      const used = await applyCode(code);
      setState("idle");
      setProblem(used ? "Your code is in. Check the new total, then place the order." : "The code didn't work. Look at the message beside it, or place the order without it.");
      return;
    }
    setState("sending");
    key.current ??= crypto.randomUUID();
    try {
      const order = await api<{ id: string }>("orders", {
        body: {
          ...f, note: get("note"), key: key.current, expectedTotal: total, ...(offer && { offer: offer.code }), wantsOffers: form.has("wantsOffers"),
          items: cartLines.map((l) => ({ slug: l.item.slug, ...(l.item.colour && { colour: l.item.colour }), qty: l.item.qty })),
        },
      });
      setState("placed");
      clearCart();
      saveCode("");
      if (me) void refreshMe();
      router.push(`/order?id=${order.id}`);
    } catch (failed) {
      setState("idle");
      setProblem(messageOf(failed));
      // Prices or stock moved: show the new ones and treat the next try as a new order.
      if (failed instanceof ApiError && failed.status === 409) {
        key.current = null;
        void refreshCatalogue();
      }
      if (failed instanceof ApiError && failed.code === "bad_offer") {
        setOffer(null);
        key.current = null;
      }
    }
  }

  const field = (name: Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, optional = false) => (
    <div>
      <label htmlFor={name} className="field-label">
        {label} {optional && <Optional />}
      </label>
      <input id={name} name={name} className="field" aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-error` : undefined} {...props} />
      {errors[name] && <FieldError id={`${name}-error`}>{errors[name]}</FieldError>}
    </div>
  );

  return (
    <div className="container-saaj grid gap-8 pb-[clamp(70px,9vw,120px)] lg:grid-cols-[1.35fr_1fr] lg:gap-[clamp(40px,6vw,96px)]">
      <form
        ref={form}
        onSubmit={submit}
        // A field that is being corrected stops complaining.
        onChange={(e) => {
          const name = (e.target as unknown as HTMLInputElement).name as Fields;
          if (errors[name]) setErrors({ ...errors, [name]: undefined });
        }}
        // The code from a voucher's link goes in as soon as we know their number.
        onBlur={(e) => {
          const { name, value } = e.target as unknown as HTMLInputElement;
          if (name === "phone" && value && code && !offer && sarees != null && refused !== code) void applyCode(code, true);
        }}
        noValidate className="order-2 space-y-5 lg:order-1">
        <h2 className="text-[1.75rem]">Where should we send it?</h2>
        {!me && (
          <p className="text-ink-soft">
            Have an account?{" "}
            <Link href="/account" className="link">
              Sign in
            </Link>{" "}
            to fill this in for you.
          </p>
        )}
        {field("name", "Full name", { autoComplete: "name", defaultValue: me?.name })}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("phone", "WhatsApp number", { type: "tel", inputMode: "tel", autoComplete: "tel", defaultValue: me?.phone })}
          {field("email", "Email", { type: "email", autoComplete: "email", defaultValue: me?.email }, true)}
        </div>
        <div>
          <label htmlFor="address" className="field-label">
            House, street and area
          </label>
          <textarea id="address" name="address" rows={3} defaultValue={me?.address?.address} autoComplete="street-address" className="field resize-y" aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "address-error" : undefined} />
          {errors.address && <FieldError id="address-error">{errors.address}</FieldError>}
        </div>
        <div className="grid gap-5 sm:grid-cols-[1fr_1.3fr_1.5fr]">
          {field("pincode", "PIN code", { inputMode: "numeric", autoComplete: "postal-code", maxLength: 6, defaultValue: me?.address?.pincode })}
          {field("city", "City or town", { autoComplete: "address-level2", defaultValue: me?.address?.city })}
          <div>
            <label htmlFor="state" className="field-label">
              State
            </label>
            <select id="state" name="state" defaultValue={me?.address?.state ?? ""} autoComplete="address-level1" className="field" aria-invalid={Boolean(errors.state)} aria-describedby={errors.state ? "state-error" : undefined}>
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
          <label htmlFor="note" className="field-label">
            Anything we should know? <Optional />
          </label>
          <textarea id="note" name="note" rows={2} maxLength={600} className="field resize-y" />
        </div>

        {!me?.wantsOffers && (
          <label className="flex cursor-pointer items-start gap-3 leading-snug">
            <input type="checkbox" name="wantsOffers" className="mt-0.5 size-5 shrink-0 accent-rose-600" />
            Tell me about new sarees, offers and exhibitions on WhatsApp or email. I can stop any time.
          </label>
        )}

        {problem && (
          <p ref={problemBox} tabIndex={-1} role="alert" className="rounded-lg bg-rose-50 px-4 py-3 font-semibold text-rose-600">
            {problem}
          </p>
        )}

        {ordersOpen ? (
          <>
            <button type="submit" className="btn-primary min-h-14 w-full" disabled={state === "sending" || short}>
              {state === "sending" ? "Placing your order…" : short ? "Check your bag first" : "Place order, pay later"}
            </button>
            <p className="leading-relaxed text-ink-soft">
              You don&rsquo;t pay on this page. We message you on WhatsApp with the final total and how to pay. All sales are final, and orders are packed after payment.{" "}
              <Link href="/shipping-returns" className="link">
                Shipping and returns
              </Link>
              .{" "}
              <Link href="/privacy-policy" className="link">
                How we use your details
              </Link>
              .
            </p>
          </>
        ) : (
          <div className="rounded-lg bg-rose-50 p-5">
            <p>We&rsquo;ve paused website orders for now. Message us and we&rsquo;ll help you directly.</p>
            <a href={whatsappLink(`Hello ${site.name}! I'd like to order: ${cartLines.map((l) => l.product.name).join(", ")}`)} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-4">
              Message us on WhatsApp
            </a>
          </div>
        )}
      </form>

      <aside className="order-1 self-start rounded-lg bg-ivory-100 p-5 md:p-7 lg:sticky lg:top-36 lg:order-2" aria-labelledby="summary-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="summary-heading" className="text-[1.75rem]">
            Your order
          </h2>
          <Link href="/cart" className="link">
            Change
          </Link>
        </div>
        <ul className="mt-4 divide-y divide-navy-800/10">
          {cartLines.map(({ item, product }) => (
            <li key={`${item.slug}-${item.colour ?? ""}`} className="flex gap-4 py-4">
              <div className="relative h-23 w-16 shrink-0 overflow-hidden rounded-md bg-ivory-200">
                {product.images[0] && <Image src={product.images[0].src} alt="" fill sizes="64px" className="object-cover object-top" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-tight font-semibold text-navy-800">{product.name}</p>
                <p className="mt-1 text-ink-soft">Quantity {item.qty}</p>
                {product.left != null && item.qty > product.left && <p className="mt-1 font-semibold text-rose-600">{product.left === 0 ? "Sold out. Please remove it." : `Only ${product.left} left.`}</p>}
              </div>
              <p className="font-bold">{product.price == null ? "On request" : formatPrice(product.price * item.qty)}</p>
            </li>
          ))}
        </ul>
        {sarees != null && (
          <div className="border-t border-navy-800/15 py-4">
            {offer ? (
              <p className="flex items-center justify-between gap-3">
                <span>
                  <strong className="font-bold text-rose-600">{offer.code}</strong> {offer.title}
                </span>
                <button type="button" className="link min-h-10" onClick={() => (setOffer(null), setCode(""), saveCode(""))}>
                  Remove
                </button>
              </p>
            ) : (
              <>
                <label htmlFor="offer-code" className="field-label">
                  Have a code?
                </label>
                <div className="flex gap-2">
                  <input id="offer-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), code && void applyCode(code))} autoCapitalize="characters" autoComplete="off" className="field min-w-0 flex-1" />
                  <button type="button" className="btn-outline min-h-13 !px-5" disabled={!code} onClick={() => void applyCode(code)}>
                    Use
                  </button>
                </div>
                {offers.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {offers.map((o) => (
                      <li key={o.code}>
                        <button type="button" onClick={() => void applyCode(o.code)} className="min-h-11 rounded-lg border-[1.5px] border-dashed border-gold-500 bg-white px-4 pt-0.5 text-left font-semibold transition-colors hover:border-navy-800">
                          {o.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {offerProblem && <p role="alert" className="field-error">{offerProblem}</p>}
          </div>
        )}
        <dl className="space-y-2 border-t border-navy-800/15 pt-4">
          {offer && (
            <div className="flex justify-between font-semibold text-rose-600">
              <dt>Offer</dt>
              <dd>− {formatPrice(offer.discount)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-ink-soft">Delivery</dt>
            <dd>We&rsquo;ll confirm with you</dd>
          </div>
          <div className="flex items-baseline justify-between text-2xl font-bold text-navy-800">
            <dt>Total</dt>
            <dd>{total == null ? "We’ll confirm with you" : formatPrice(total)}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

const FieldError = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <p id={id} className="field-error" role="alert">
    {children}
  </p>
);
const Optional = () => <span className="font-medium text-ink-soft">(optional)</span>;
