"use client";

import { useStore } from "@/components/store/StoreProvider";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { whatsappLink } from "@/lib/format";

/** WhatsApp button on computers (phones have it in the bottom bar) and the small "saved" message. */
export function FloatingActions() {
  const { toast } = useStore();
  return (
    <>
      <a
        href={whatsappLink("Hello SAAJ! I'd like to know more about your sarees.")}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with SAAJ on WhatsApp"
        className="fixed right-6 bottom-6 z-40 hidden size-14 place-items-center rounded-full bg-[#1f7a4d] text-white transition-colors hover:bg-[#17603c] lg:grid"
      >
        <WhatsAppIcon size={28} />
      </a>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center px-4">
        {toast && <p className="animate-fade-in rounded-full bg-navy-900 px-5 py-3 text-[0.95rem] text-white">{toast}</p>}
      </div>
    </>
  );
}
