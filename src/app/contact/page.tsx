import type { Metadata } from "next";
import { site } from "@/lib/site";
import { SHOP_ON } from "@/lib/shop-api";
import { whatsappLink } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Placeholder, SectionHeading } from "@/components/ui/SectionHeading";
import { ContactForm } from "@/components/contact/ContactForm";
import { ChevronDownIcon, WhatsAppIcon } from "@/components/ui/Icons";

export const metadata: Metadata = {
  title: "Contact",
  description: "Talk to SAAJ on WhatsApp or Instagram — enquiries, orders and exhibition visits.",
  alternates: { canonical: "/contact" },
};

// Answers are limited to what SAAJ states publicly; open questions are marked.
const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: "How do I place an order?",
    a: SHOP_ON
      ? "Add sarees to your bag and place your order on this site. We then message you on WhatsApp with the final total and how to pay. You can also order by WhatsApp or Instagram DM."
      : "Add sarees to your bag and tap “Place order on WhatsApp”, or message us directly on WhatsApp or Instagram DM. We’ll confirm availability, the final price and payment details personally.",
  },
  { q: "Do you ship across India?", a: "Yes, anywhere in India." },
  { q: "Do you offer Cash on Delivery?", a: "No. All orders are prepaid; we don’t offer COD." },
  {
    q: "Can I return or exchange a saree?",
    a: "We don’t accept returns. Please ask us for extra photos, videos or details before you order. We’re happy to help you choose.",
  },
  {
    q: "How long does delivery take?",
    a: (
      <>
        We’ll share the expected timeline when your order is confirmed. <Placeholder>Add standard dispatch &amp; delivery times</Placeholder>
      </>
    ),
  },
  {
    q: "Which payment methods do you accept?",
    a: (
      <>
        Payment details are shared on WhatsApp when we confirm your order. <Placeholder>List accepted methods (UPI, bank transfer…)</Placeholder>
      </>
    ),
  },
  {
    q: "Where can I see your sarees in person?",
    a: "At exhibitions. Follow us on Instagram for dates and stall numbers.",
  },
];

export default function ContactPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs
      .filter((f) => typeof f.a === "string")
      .map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }} />
      <PageHeader
        title={
          <>
            Talk <em className="text-rose-600">to us</em>
          </>
        }
        intro="Ask about a saree, an order, or where to find us next. We reply ourselves."
      />
      <section className="container-saaj grid gap-10 pb-14 md:pb-24 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <div>
          <a href={whatsappLink("Hello SAAJ!")} target="_blank" rel="noopener noreferrer" className="btn-whatsapp w-full sm:w-auto">
            <WhatsAppIcon size={20} /> Chat on WhatsApp
          </a>
          <dl className="mt-6 border-t border-sand-300">
            {[
              { label: "Phone", value: site.phoneDisplay, href: `tel:+${site.whatsappNumber}` },
              { label: "Email", value: site.email, href: `mailto:${site.email}` },
              { label: "Instagram", value: `@${site.instagram.handle}`, href: site.instagram.url },
              { label: "Place", value: site.address },
            ].map((c) => (
              <div key={c.label} className="border-b border-sand-300 py-4">
                <dt className="text-ink-soft">{c.label}</dt>
                <dd className="mt-0.5 text-lg break-words text-navy-800">
                  {c.href ? (
                    <a href={c.href} className="link" {...(c.href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}>
                      {c.value}
                    </a>
                  ) : (
                    c.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="rounded-2xl bg-rose-50 p-5 md:p-9">
          <h2 className="text-[1.75rem] md:text-[2.1rem]">Send a message</h2>
          <div className="mt-5">
            <ContactForm />
          </div>
        </div>
      </section>

      <section id="faq" className="container-saaj scroll-mt-24 pb-16 md:pb-24" aria-labelledby="faq-heading">
        <SectionHeading id="faq-heading" accent="answers">
          Questions and
        </SectionHeading>
        <div className="mt-4 border-t border-sand-300 md:mt-8">
          {faqs.map((f) => (
            <details key={f.q} className="group border-b border-sand-300">
              <summary className="flex min-h-15 cursor-pointer list-none items-center justify-between gap-5 py-3 text-lg leading-snug text-navy-800 [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDownIcon size={20} className="shrink-0 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <div className="max-w-2xl pb-5 leading-relaxed text-ink-soft">{f.a}</div>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
