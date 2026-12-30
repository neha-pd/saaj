"use client";

/**
 * What every working screen of the dashboard shares: the window for the next step of an order, the card
 * that says what just happened, one order opened at the side, and short messages with an Undo.
 */
import { useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Overlay } from "@/components/ui/Overlay";
import { messageOf } from "@/lib/shop-api";
import { go } from "./Dashboard";
import { NewOrder } from "./NewOrder";
import { OrderDetail } from "./OrderDetail";
import { DoneCard, StepWindow, deliver as markDelivered, type Any, type Done, type StepKind } from "./OrderSteps";
import type { OrderFull } from "./types";

type Said = { text: string; undo?: () => Promise<unknown>; bad?: boolean };
type DeskApi = {
  /** Something changed: every list on the screen reads again. */
  changed: () => void;
  /** Opens the window for one step of an order. "delivered" needs no window. */
  step: (order: Any, what: StepKind | "delivered") => void;
  finish: (what: Done["what"], order: OrderFull, before: Any) => void;
  /** Opens an order at the side. */
  see: (number: string) => void;
  say: (text: string, undo?: () => Promise<unknown>) => void;
  /** Says what went wrong. */
  sorry: (e: unknown) => void;
};
const DeskContext = createContext<DeskApi | null>(null);
export const useDesk = () => useContext(DeskContext)!;

export function Desk({ tab, version, changed, children }: { tab: string; version: number; changed: () => void; children: React.ReactNode }) {
  const params = useSearchParams();
  const number = params.get("order");
  const adding = params.get("add") === "order";
  const [step, setStep] = useState<{ order: Any; what: StepKind } | null>(null);
  const [done, setDone] = useState<(Done & { tab: string }) | null>(null);
  const [said, setSaid] = useState<Said | null>(null);

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), said.undo ? 8000 : 4500);
    return () => clearTimeout(t);
  }, [said]);

  const say = useCallback((text: string, undo?: () => Promise<unknown>) => setSaid({ text, undo }), []);
  const sorry = useCallback((e: unknown) => setSaid({ text: messageOf(e), bad: true }), []);
  const see = useCallback((n: string) => {
    setDone(null);
    go({ order: n, add: null });
  }, []);
  const finish = useCallback(
    (what: Done["what"], order: OrderFull, before: Any) => {
      setStep(null);
      setSaid(null);
      setDone({ what, order, before, tab });
      go({ order: null, add: null }, true);
      changed();
    },
    [changed, tab],
  );
  const open = useCallback<DeskApi["step"]>(
    (order, what) => {
      setDone(null);
      if (what === "delivered") void markDelivered(order).then((o) => finish("delivered", o, order), sorry);
      else setStep({ order, what });
    },
    [finish, sorry],
  );
  const desk = useMemo(() => ({ changed, step: open, finish, see, say, sorry }), [changed, open, finish, see, say, sorry]);

  const card = done && done.tab === tab ? done : null;
  const closeStep = useCallback(() => setStep(null), []);
  const closeOrder = useCallback(() => go({ order: null }), []);
  const closeNew = useCallback(() => go({ add: null }), []);

  return (
    <DeskContext.Provider value={desk}>
      {children}
      {/* An order stays in the address while one of its steps is open, and comes back when that window is closed. */}
      <Overlay open={Boolean(number) && !step && !card} onClose={closeOrder} label="Order" variant="right" className="!max-w-[36rem]">
        {number && <OrderDetail key={number} number={number} version={version} />}
      </Overlay>
      <Overlay open={adding && !number} onClose={closeNew} label="Add an order" variant="right" className="!max-w-[36rem]">
        <NewOrder />
      </Overlay>
      <StepWindow step={step} onClose={closeStep} onDone={finish} />
      {card && !step && (
        <DoneCard
          key={card.order.number + card.what + card.order.updatedAt}
          done={card}
          onClose={() => setDone(null)}
          onSee={() => see(card.order.number)}
          onUndone={() => (setDone(null), changed(), say("Taken back"))}
          onNext={(o) => (setDone(null), setStep({ order: o, what: "tracking" }))}
        />
      )}
      {said && !(card && !step) && (
        <div role={said.bad ? "alert" : "status"} className={`fixed inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex w-fit max-w-[36rem] animate-fade-up items-center gap-4 rounded-xl py-2.5 pr-2.5 pl-5 font-semibold text-white shadow-2xl shadow-navy-950/40 [animation-duration:250ms] min-[800px]:bottom-6 ${said.bad ? "bg-rose-700" : "bg-navy-800"}`}>
          <span className="py-2 leading-snug">{said.text}</span>
          {said.undo ? (
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-lg bg-sun px-5 pt-0.5 font-bold text-navy-800 hover:bg-gold-300"
              onClick={() => {
                const { undo } = said;
                setSaid(null);
                void undo!().then(() => (changed(), say("Taken back")), sorry);
              }}
            >
              Undo
            </button>
          ) : (
            <span className="w-2" />
          )}
        </div>
      )}
    </DeskContext.Provider>
  );
}
