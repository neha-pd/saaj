"use client";

import { useStore } from "@/components/store/StoreProvider";
import { WhatsAppIcon } from "@/components/ui/Icons";
import { whatsappLink } from "@/lib/format";

/** WhatsApp button on computers (phones have the bottom bar there) and the small "saved" message, which stays above that bar. */
export function FloatingActions() {
  const { toast } = useStore();
  return (
    <>
      <a
        href={whatsappLink("Hello SAAJ! I'd like to know more about your sarees.")}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with SAAJ on WhatsApp"
        className="fixed right-6 bottom-6 z-20 hidden size-14 place-items-center rounded-full bg-[#1f7a4d] text-white transition-colors hover:bg-navy-800 min-[900px]:grid"
      >
        <WhatsAppIcon size={28} />
      </a>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(9.25rem+env(safe-area-inset-bottom))] z-[70] flex justify-center px-4 min-[900px]:bottom-8">
        {toast && <p className="animate-fade-in rounded-lg bg-navy-900 px-5 pt-3 pb-2.5 font-semibold text-white">{toast}</p>}
      </div>
    </>
  );
}
