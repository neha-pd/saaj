"use client";

/** The signed-in customer, shared by the whole site. */
import { useSyncExternalStore } from "react";
import { SHOP_ON, api } from "./shop-api";

export type Offer = { code: string; title: string; minTotal: number; endsOn: string };
export type AccountOrder = { id: string; number: string; status: string; createdAt: string; total: number | null; due: number | null; payment: string; tracking: string; courier: string; items: { slug: string; name: string; photo: string; qty: number }[] };
export type Me = {
  name: string; phone: string; email: string; wantsOffers: boolean; group: "new" | "first" | "second" | "regular"; offers: Offer[];
  address: { address: string; city: string; state: string; pincode: string } | null; orders: AccountOrder[];
};
type State = { me: Me | null; googleClientId: string; status: "loading" | "ready" };

const start: State = { me: null, googleClientId: "", status: SHOP_ON ? "loading" : "ready" };
let current = start;
let asked = false;
const listeners = new Set<() => void>();
const publish = (next: Partial<State>) => {
  current = { ...current, ...next, status: "ready" };
  listeners.forEach((l) => l());
};

export const refreshMe = () => api<{ me: Me | null; googleClientId: string }>("me").then(publish, () => publish({}));
export const setMe = (me: Me | null) => publish({ me });

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!asked && SHOP_ON) {
    asked = true;
    void refreshMe();
  }
  return () => void listeners.delete(listener);
}
export const useAccount = () => useSyncExternalStore(subscribe, () => current, () => start);

export async function signOut() {
  await api("me", { method: "DELETE" }).catch(() => {});
  setMe(null);
}
