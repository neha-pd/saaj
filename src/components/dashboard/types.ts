export type Payment = "price_needed" | "unpaid" | "part_paid" | "paid";
export type OrderState = "new" | "confirmed" | "shipped" | "delivered" | "cancelled";
export type Customer = { name: string; phone: string; email: string; address: string; city: string; state: string; pincode: string };

export type OrderRow = {
  id: string; number: string; source: "website" | "staff"; status: OrderState; customer: Customer; customerNote: string; courier: string; tracking: string; trackingLink: { url: string; exact: boolean } | null;
  createdAt: string; updatedAt: string; itemsTotal: number | null; shipping: number | null; discount: number; total: number | null; paid: number; due: number | null;
  payment: Payment; summary: string; photo: string; pieces: number;
};
export type OrderFull = Omit<OrderRow, "summary" | "photo" | "pieces"> & {
  items: { id: number; slug: string; name: string; colour: string; photo: string; qty: number; price: number | null }[];
  payments: { id: number; amount: number; method: string; reference: string; receivedAt: string; recordedBy: string }[];
  events: { at: string; who: string; what: string }[];
  offerCode: string; pastOrders: number;
  /** WhatsApp messages that fit the order now. */
  messages?: Partial<Record<"ask" | "paid" | "sent" | "delivered", string>>;
};
export type Photo = { src: string; alt: string; width: number; height: number };
export type Saree = {
  slug: string; name: string; code: string | null; price: number | null; mrp: number | null; stock: number | null; description: string; fabric: string; weave: string; length: string;
  blousePiece: string; care: string; badge: string; instagramUrl: string; collections: string[]; colours: { name: string; hex: string }[]; photos: Photo[];
  rank: number; hidden: boolean; nameIsPlaceholder: boolean; added: string; updatedAt: string;
};
export type Summary = {
  newOrders: number; toCollect: number; toShip: number; onTheWay: number; amountDue: number; refundsDue: number; ordersThisMonth: number; receivedThisMonth: number;
  lowStock: { slug: string; name: string; stock: number }[];
  /** Money received on each of the last seven days in India, today last. */
  week: { day: string; amount: number }[];
};
export type Settings = { paymentNote: string; payDetails: string; ordersOpen: boolean; geminiUrl: string };
export type Staff = { id: string; name: string; role: "owner" | "staff" };

export type Group = "new" | "first" | "second" | "regular";
export type Person = { id: string; phone: string; name: string; email: string; wantsOffers: boolean; note: string; joinedAt: string; hasAccount: boolean; orders: number; spent: number; lastOrder: string | null; group: Group };
export type OfferRow = { code: string; title: string; percent: number | null; amount: number | null; minTotal: number; audience: "everyone" | "first" | "second" | "regular"; endsOn: string; active: boolean; over: boolean; used: number };
export type MessageRow = { id: string; audience: "everyone" | Group; subject: string; createdBy: string; createdAt: string; sent: number; waiting: number; failed: number };
