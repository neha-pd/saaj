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
  /** Set while the whole shop is closed for visitors. */
  closed?: { message: string; opensAt: string; since: string; by: string } | null;
};
export type Settings = { paymentNote: string; payDetails: string; ordersOpen: boolean; geminiUrl: string };
export type Staff = { id: string; name: string; role: "owner" | "staff" };

export type Group = "new" | "first" | "second" | "regular";
export type Person = { id: string; phone: string; name: string; email: string; wantsOffers: boolean; note: string; joinedAt: string; hasAccount: boolean; orders: number; spent: number; lastOrder: string | null; group: Group };
/** One discount code with its results. A voucher is a code with maxUses 1; `batch` is the set it was made in. */
export type OfferRow = {
  code: string; title: string; percent: number | null; amount: number | null; minTotal: number; maxDiscount: number | null; audience: "everyone" | "first" | "second" | "regular"; startsOn: string; endsOn: string;
  active: boolean; over: boolean; maxUses: number | null; perPerson: number | null; onSite: boolean; phone: string; batch: string; state: "on" | "off" | "ended" | "starts later" | "used up";
  used: number; sales: number; given: number; received: number; newCustomers: number; lastUsed: string | null; opened: number; tried: number; refused: number;
};
export type OfferReport = {
  days: number; totals: { used: number; sales: number; given: number; received: number; newCustomers: number; allOrders: number }; daily: { day: string; used: number; sales: number }[]; codes: OfferRow[];
  orders: { number: string; customer: string; at: string; code: string; given: number; total: number; status: string }[];
};
export type Voucher = { code: string; link: string; name?: string; phone?: string; wantsOffers?: boolean };
export type VoucherSet = { set: string; title: string; endsOn: string; vouchers: Voucher[] };
export type MessageRow = { id: string; audience: "everyone" | Group; subject: string; createdBy: string; createdAt: string; sent: number; waiting: number; failed: number };
