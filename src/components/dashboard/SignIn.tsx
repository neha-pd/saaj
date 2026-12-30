"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Roundel } from "@/components/ui/Logo";
import { api } from "@/lib/shop-api";
import { go } from "./Dashboard";
import type { Staff } from "./types";
import { CopyButton, Field, Problem, button, input, textButton, useAction } from "./ui";

type Mode = "password" | "passcode" | "forgot";

export function SignIn({ needsSetup, onDone }: { needsSetup: boolean; onDone: (staff: Staff) => void }) {
  const reset = useSearchParams().get("reset");
  const { busy, problem, run } = useAction();
  const [mode, setMode] = useState<Mode>("password");
  const [made, setMade] = useState<{ staff: Staff; passcode: string } | null>(null);
  const [told, setTold] = useState(false);
  const submit = (work: (f: Record<string, string>) => Promise<unknown>) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    void run(() => work(f));
  };
  const swap = (to: Mode, label: string) => (
    <button type="button" className={textButton} onClick={() => (setMode(to), setTold(false))}>
      {label}
    </button>
  );
  const newPassword = <Field label="Password" hint="At least 10 characters.">{(id) => <input id={id} name="password" type="password" required minLength={10} autoComplete="new-password" className={input} />}</Field>;
  const email = (auto = "username") => <Field label="Email">{(id) => <input id={id} name="email" type="email" required autoComplete={auto} className={input} />}</Field>;

  if (made) {
    return (
      <Shell title={`Welcome, ${made.staff.name}`}>
        <p className="text-ink-soft">This is your spare passcode. It gets you in if you ever lose your password, so keep it somewhere safe. It is shown only once.</p>
        <Passcode value={made.passcode} />
        <button type="button" className={`${button.primary} w-full`} onClick={() => onDone(made.staff)}>
          I&rsquo;ve saved it
        </button>
      </Shell>
    );
  }
  if (reset) {
    return (
      <Shell title="Choose a new password">
        <form
          className="space-y-5"
          onSubmit={submit(async ({ password }) => {
            const { staff } = await api<{ staff: Staff }>("admin/reset", { body: { token: reset, password } });
            go({ reset: null }, true); // the used link leaves the address bar
            onDone(staff);
          })}
        >
          {newPassword}
          <Problem>{problem}</Problem>
          <button className={`${button.primary} w-full`} disabled={busy}>Save and sign in</button>
          <button type="button" className={textButton} onClick={() => go({ reset: null }, true)}>Back to sign in</button>
        </form>
      </Shell>
    );
  }
  if (needsSetup) {
    return (
      <Shell title="Set up SAAJ">
        <form className="space-y-5" onSubmit={submit(async (f) => setMade(await api("admin/setup", { body: f })))}>
          <Field label="Your name">{(id) => <input id={id} name="name" required autoComplete="name" className={input} />}</Field>
          {email("email")}
          {newPassword}
          <Field label="Setup code" hint="The code that was set when the shop was installed.">{(id) => <input id={id} name="setupCode" type="password" required autoComplete="off" className={input} />}</Field>
          <Problem>{problem}</Problem>
          <button className={`${button.primary} w-full`} disabled={busy}>Create the owner account</button>
        </form>
      </Shell>
    );
  }
  if (mode === "forgot") {
    return (
      <Shell title="Forgot your password?">
        {told ? (
          <p role="status" className="leading-relaxed">If this email has an account, we&rsquo;ve sent it a link to choose a new password. The link works once, for 30 minutes. Check Spam too.</p>
        ) : (
          <form className="space-y-5" onSubmit={submit(async (f) => (await api("admin/forgot", { body: f }), setTold(true)))}>
            {email()}
            <Problem>{problem}</Problem>
            <button className={`${button.primary} w-full`} disabled={busy}>Email me a link</button>
          </form>
        )}
        <p className="flex flex-wrap justify-between gap-x-4">{swap("password", "Back to sign in")}{swap("passcode", "Use my passcode")}</p>
      </Shell>
    );
  }
  return (
    <Shell title="Sign in">
      <form key={mode} className="space-y-5" onSubmit={submit(async (f) => onDone((await api<{ staff: Staff }>("admin/session", { body: f })).staff))}>
        {mode === "password" ? (
          <>
            {email()}
            <Field label="Password">{(id) => <input id={id} name="password" type="password" required autoComplete="current-password" className={input} />}</Field>
          </>
        ) : (
          <Field label="Your passcode" hint="Lost it? The owner can make a new one.">{(id) => <input id={id} name="passcode" type="password" required autoComplete="off" autoCapitalize="characters" className={input} />}</Field>
        )}
        <Problem>{problem}</Problem>
        <button className={`${button.primary} w-full`} disabled={busy}>Sign in</button>
      </form>
      <p className="flex flex-wrap justify-between gap-x-4">
        {swap("forgot", "Forgot password?")}
        {mode === "password" ? swap("passcode", "Use a passcode") : swap("password", "Use my password")}
      </p>
    </Shell>
  );
}

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="grid min-h-dvh place-items-center bg-navy-800 px-4 py-10">
    <div className="w-full max-w-[26rem]">
      <p className="mb-7 flex items-center justify-center gap-4 text-[2.6rem] leading-none font-extrabold tracking-tight text-white [font-stretch:125%]">
        <Roundel className="size-[4.5rem] ring-2 ring-sun" />
        <span className="sj-word pt-1">SAAJ</span>
      </p>
      <div className="space-y-5 rounded-xl bg-white p-6 sm:p-8">
        <h1 className="text-[2rem]">{title}</h1>
        {children}
      </div>
      <p className="mt-5 text-center">
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">
          See the shop
        </Link>
      </p>
    </div>
  </div>
);

export const Passcode = ({ value }: { value: string }) => (
  <div className="space-y-3">
    <p className="rounded-lg border-2 border-dashed border-navy-800/40 bg-white px-3 pt-5 pb-4 text-center text-xl font-bold tracking-wide text-balance break-words text-navy-800 select-all">{value}</p>
    <CopyButton text={value} label="Copy passcode" />
  </div>
);
