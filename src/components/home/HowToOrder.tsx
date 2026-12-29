import Image from "next/image";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { whatsappLink } from "@/lib/format";
import { SHOP_ON } from "@/lib/shop-api";
import { WhatsAppIcon } from "@/components/ui/Icons";

/** Ordering steps: on the website when the backend is on, otherwise on WhatsApp. */
const steps = SHOP_ON ? [
  { title: "Choose your saree", text: "Add it to your bag and place your order here in a minute." },
  { title: "Pay after we message you", text: "We send the final total and how to pay on WhatsApp." },
  { title: "Delivered to your door", text: "We ship across India, carefully packed." },
] : [
  { title: "Choose your saree", text: "Browse the collection and save the ones you love to your wishlist." },
  { title: "Message us on WhatsApp", text: "Send us the saree in one tap. We confirm price, availability and details personally." },
  { title: "Delivered to your door", text: "We ship across India, carefully packed." },
];

export function HowToOrder() {
  return (
    <section className="py-14 md:py-24" aria-labelledby="order-heading">
      <div className="container-saaj grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-ivory-200 lg:aspect-[5/6] lg:max-h-[38rem]">
          <Image src="/site/s-folded.webp" alt="Four folded handloom sarees on a wooden bench beside a window" fill sizes="(min-width: 1024px) 46vw, 94vw" className="object-cover" />
        </div>
        <div>
          <SectionHeading id="order-heading" accent="works">
            How ordering
          </SectionHeading>
          <ol className="mt-4 md:mt-8">
            {steps.map((s) => (
              <li key={s.title} className="border-b border-sand-300 py-5">
                <h3 className="text-xl md:text-2xl">{s.title}</h3>
                <p className="mt-1.5 max-w-md leading-relaxed text-ink-soft">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-ink-soft">Prepaid only, no cash on delivery. All sales are final.</p>
          <a href={whatsappLink("Hello SAAJ! I'd like to order a saree.")} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-6 w-full sm:w-auto">
            <WhatsAppIcon size={20} /> {SHOP_ON ? "Ask us on WhatsApp" : "Order on WhatsApp"}
          </a>
        </div>
      </div>
    </section>
  );
}
