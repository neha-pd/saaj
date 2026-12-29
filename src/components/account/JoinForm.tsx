"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { setMe, useAccount, type Me } from "@/lib/account";
import { whatsappLink } from "@/lib/format";
import { ApiError, api, messageOf } from "@/lib/shop-api";

type Google = { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } };
type Mode = "join" | "sign-in" | "forgot";

/** Joining and signing in, in one small form. Google first when the owner has switched it on. */
export function JoinForm({ start = "join", onDone, onDark = false }: { start?: Mode; onDone?: () => void; onDark?: boolean }) {
  const { googleClientId } = useAccount();
  const [mode, setMode] = useState<Mode>(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [told, setTold] = useState(false);

  async function run(work: () => Promise<Me>) {
    setBusy(true);
    setProblem(null);
    try {
      setMe(await work());
      onDone?.();
    } catch (e) {
      setProblem(messageOf(e));
      if (e instanceof ApiError && e.code === "has_account") setMode("sign-in");
    } finally {
      setBusy(false);
    }
  }

  const label = `mb-1.5 block ${onDark ? "text-white" : "text-navy-800"}`;
  const quiet = `font-medium underline decoration-1 underline-offset-4 ${onDark ? "text-white" : "text-navy-800"}`;
  const field = (name: string, title: string, more: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => (
    <div>
      <label htmlFor={`${mode}-${name}`} className={label}>
        {title}
      </label>
      <input id={`${mode}-${name}`} name={name} className="field min-h-12" {...more} />
      {hint && <p className={`mt-1 text-[0.95rem] ${onDark ? "text-white/80" : "text-ink-soft"}`}>{hint}</p>}
    </div>
  );
  const pin = (title: string, auto: string, hint?: string) => field("pin", title, { type: "password", inputMode: "numeric", pattern: "[0-9]{6}", maxLength: 6, autoComplete: auto, required: true }, hint);

  if (mode === "forgot") {
    return (
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const phone = String(new FormData(e.currentTarget).get("phone"));
          setBusy(true);
          setProblem(null);
          try {
            await api("me/forgot", { body: { phone } });
            setTold(true);
          } catch (x) {
            setProblem(messageOf(x));
          } finally {
            setBusy(false);
          }
        }}
      >
        {told ? (
          <p role="status" className="leading-relaxed">If this number has an account with an email, we&rsquo;ve sent a link to it. It works for 30 minutes. No email? Message us from this number.</p>
        ) : (
          field("phone", "Your mobile number", { type: "tel", inputMode: "tel", autoComplete: "tel", required: true })
        )}
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{problem}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {!told && <button className="btn-primary" disabled={busy}>Email me a link</button>}
          <a href={whatsappLink("Hello SAAJ! I forgot my PIN. Please send me a new one.")} target="_blank" rel="noopener noreferrer" className="btn-outline">
            Ask on WhatsApp
          </a>
        </div>
        <button type="button" className={quiet} onClick={() => (setMode("sign-in"), setProblem(null), setTold(false))}>
          Back to sign in
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      {googleClientId && (
        <>
          <GoogleButton clientId={googleClientId} onCredential={(credential) => void run(() => api<Me>("me/google", { body: { credential } }))} />
          <p className={`flex items-center gap-3 text-[0.95rem] before:h-px before:flex-1 before:bg-current/25 after:h-px after:flex-1 after:bg-current/25 ${onDark ? "text-white/80" : "text-ink-soft"}`}>or with your number</p>
        </>
      )}
      <form
        key={mode}
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const s = (k: string) => String(f.get(k) ?? "").trim();
          void run(() => (mode === "join" ? api<Me>("me/join", { body: { name: s("name"), phone: s("phone"), email: s("email"), pin: s("pin"), wantsOffers: f.has("wantsOffers") } }) : api<Me>("me/sign-in", { body: { phone: s("phone"), pin: s("pin") } })));
        }}
      >
        {mode === "join" && field("name", "Your name", { autoComplete: "name", required: true, minLength: 2 })}
        {field("phone", "Mobile number", { type: "tel", inputMode: "tel", autoComplete: "tel", required: true })}
        {mode === "join" && field("email", "Email (optional)", { type: "email", autoComplete: "email" })}
        {mode === "join" ? pin("Choose a 6-digit PIN", "new-password", "You sign in with your number and this PIN.") : pin("Your PIN", "current-password")}
        {mode === "join" && (
          <label className="flex cursor-pointer items-start gap-3 leading-snug">
            <input type="checkbox" name="wantsOffers" className="mt-0.5 size-5 shrink-0 accent-rose-600" />
            Tell me about new sarees, offers and exhibitions on WhatsApp or email. I can stop any time.
          </label>
        )}
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{problem}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "One moment…" : mode === "join" ? "Create my account" : "Sign in"}
        </button>
      </form>
      <p className="flex flex-wrap justify-between gap-3">
        <button type="button" className={quiet} onClick={() => (setMode(mode === "join" ? "sign-in" : "join"), setProblem(null))}>
          {mode === "join" ? "I already have an account" : "Create an account"}
        </button>
        {mode === "sign-in" && (
          <button type="button" className={quiet} onClick={() => (setMode("forgot"), setProblem(null))}>
            Forgot PIN?
          </button>
        )}
      </p>
    </div>
  );
}

function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (credential: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const answer = useRef(onCredential);
  useEffect(() => void (answer.current = onCredential));
  useEffect(() => {
    const google = (window as unknown as { google?: Google }).google;
    if (!loaded || !google || !box.current) return;
    google.accounts.id.initialize({ client_id: clientId, callback: (r: { credential: string }) => answer.current(r.credential) });
    google.accounts.id.renderButton(box.current, { theme: "outline", size: "large", shape: "pill", text: "continue_with", width: Math.min(400, box.current.offsetWidth) });
  }, [loaded, clientId]);
  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={() => setLoaded(true)} />
      <div ref={box} className="flex min-h-11 justify-center" />
    </>
  );
}
