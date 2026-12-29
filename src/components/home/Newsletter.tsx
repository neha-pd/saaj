"use client";

import { useState } from "react";
import { SHOP_ON, api, messageOf } from "@/lib/shop-api";
import { SectionHeading } from "@/components/ui/SectionHeading";

/** Saves the address in SAAJ's own list (dashboard → Settings). Hidden when there is no backend to save it. */
export function Newsletter() {
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");
  if (!SHOP_ON) return null;

  return (
    <section className="bg-rose-50 py-14 md:py-20" aria-labelledby="newsletter-title">
      <div className="container-saaj grid items-center gap-6 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading id="newsletter-title" accent="first">
            Hear about new sarees
          </SectionHeading>
          <p className="mt-3 max-w-md leading-relaxed text-ink-soft">New sarees, restocks and exhibition dates, by email. No other mail.</p>
        </div>
        <div>
        {status === "done" ? (
          <p className="font-display text-2xl text-navy-800" role="status">
            You&rsquo;re on the list. Thank you!
          </p>
        ) : (
          <form
            className="flex flex-col gap-3 sm:flex-row"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const email = new FormData(e.currentTarget).get("email")?.toString().trim() ?? "";
              setStatus("sending");
              try {
                await api("subscribe", { body: { email } });
                setStatus("done");
              } catch (failed) {
                setError(messageOf(failed));
                setStatus("error");
              }
            }}
          >
            <label htmlFor="newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="newsletter-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Your email address"
              aria-invalid={status === "error"}
              aria-describedby={status === "error" ? "newsletter-error" : undefined}
              className="field min-h-12 flex-1 !rounded-full !px-5"
            />
            <button type="submit" className="btn-primary" disabled={status === "sending"}>
              Subscribe
            </button>
          </form>
        )}
        {status === "error" && (
          <p id="newsletter-error" className="mt-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        )}
        </div>
      </div>
    </section>
  );
}
