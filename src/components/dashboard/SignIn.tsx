"use client";

import { useState } from "react";
import { api } from "@/lib/shop-api";
import type { Staff } from "./types";
import { CopyButton, Field, Problem, button, input, useAction } from "./ui";

export function SignIn({ needsSetup, onDone }: { needsSetup: boolean; onDone: (staff: Staff) => void }) {
  const { busy, problem, run } = useAction();
  const [made, setMade] = useState<{ staff: Staff; passcode: string } | null>(null);

  if (made) {
    return (
      <Shell title={`Welcome, ${made.staff.name}`}>
        <p className="text-ink-soft">This is your passcode. Save it now in your password manager: it is shown only once, and you need it to sign in and to connect Gemini.</p>
        <Passcode value={made.passcode} />
        <button type="button" className={`${button.primary} w-full`} onClick={() => onDone(made.staff)}>
          I&rsquo;ve saved it
        </button>
      </Shell>
    );
  }

  return (
    <Shell title={needsSetup ? "Set up SAAJ" : "Sign in"}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          void run(async () => {
            if (needsSetup) setMade(await api("admin/setup", { body: form }));
            else onDone((await api<{ staff: Staff }>("admin/session", { body: form })).staff);
          });
        }}
      >
        {needsSetup ? (
          <>
            <Field label="Your name">{(id) => <input id={id} name="name" required autoComplete="name" className={input} />}</Field>
            <Field label="Setup code" hint="The code that was set when the shop was installed.">
              {(id) => <input id={id} name="setupCode" type="password" required autoComplete="off" className={input} />}
            </Field>
          </>
        ) : (
          <>
            {/* Gives password managers a name to save the passcode under. */}
            <input type="text" name="username" autoComplete="username" value="SAAJ staff" readOnly hidden />
            <Field label="Your passcode" hint="Lost it? Ask the owner for a new one.">
              {(id) => <input id={id} name="passcode" type="password" required autoComplete="current-password" autoCapitalize="characters" className={input} />}
            </Field>
          </>
        )}
        <Problem>{problem}</Problem>
        <button className={`${button.primary} w-full`} disabled={busy}>
          {needsSetup ? "Create the owner account" : "Sign in"}
        </button>
      </form>
    </Shell>
  );
}

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="grid min-h-[80dvh] place-items-center px-4 py-10">
    <div className="w-full max-w-sm space-y-5 border border-sand-300 bg-white p-6 sm:p-8">
      <div>
        <p className="font-display text-xl text-gold-700">SAAJ</p>
        <h1 className="mt-1 text-3xl">{title}</h1>
      </div>
      {children}
    </div>
  </div>
);

export const Passcode = ({ value }: { value: string }) => (
  <div className="space-y-2">
    <p className="border border-dashed border-gold-500 bg-ivory-100 px-3 py-4 text-center text-lg font-medium tracking-wide break-all text-navy-800 select-all">{value}</p>
    <CopyButton text={value} label="Copy passcode" />
  </div>
);
