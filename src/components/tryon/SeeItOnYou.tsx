"use client";

import { useCallback, useState } from "react";
import { JoinForm } from "@/components/account/JoinForm";
import { useStore } from "@/components/store/StoreProvider";
import { SparkIcon } from "@/components/ui/Icons";
import { Overlay } from "@/components/ui/Overlay";
import { useAccount } from "@/lib/account";
import type { Product } from "@/lib/products";
import { TryOnForm, useTryOnStatus } from "./TryOnForm";

/** "See it on you", on every saree's page. */
export function SeeItOnYou({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { me } = useAccount();
  const { addToCart } = useStore();
  const status = useTryOnStatus("try-on", open, me?.phone);
  const needsAccount = status?.ready && !me;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-4 rounded-2xl bg-rose-50 p-4 text-left transition-colors hover:bg-rose-200/50">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-rose-600 text-white">
          <SparkIcon size={26} />
        </span>
        <span>
          <span className="block text-lg leading-snug text-navy-800">See it on you</span>
          <span className="block text-ink-soft">Add your photo and see this saree on you</span>
        </span>
      </button>
      <Overlay open={open} onClose={close} label="See it on you" className="sm:!max-w-lg">
        <div className="p-5 pt-6 sm:p-8">
          <h2 className="pr-12 text-[1.9rem] leading-tight">
            See it <em className="text-rose-600">on you</em>
          </h2>
          <div className="mt-5">
            {!status ? (
              <p className="py-16 text-center text-ink-soft" role="status">One moment…</p>
            ) : needsAccount ? (
              <>
                <p className="mb-5 leading-relaxed text-ink-soft">Create a free account to use it. That keeps it fair: everyone gets 3 previews a day.</p>
                <JoinForm />
              </>
            ) : (
              <TryOnForm
                key={String(status.ready)}
                status={status}
                path="try-on"
                name={product.name}
                sareePhotos={product.images}
                personLabel="Your photo"
                agree="This is my own photo and I am 18 or older. It is used once to make the preview, and SAAJ doesn't keep it."
              >
                {({ url }) => (
                  <>
                    <button type="button" className="btn-primary" onClick={() => (close(), addToCart(product.slug))}>
                      Add to bag
                    </button>
                    <a href={url} download={`SAAJ ${product.name}.png`} className="btn-outline">
                      Save picture
                    </a>
                  </>
                )}
              </TryOnForm>
            )}
          </div>
        </div>
      </Overlay>
    </>
  );
}
