/**
 * Couriers SAAJ may send with, and how to open a parcel's tracking.
 *
 * `link` opens straight on the parcel. Checked on 30 Dec 2026 with made-up numbers: the number shows up on
 * the page. The others only have a page where the customer types the number (`page`), unless staff paste the
 * full link from the courier's message.
 */
type Courier = { name: string; hosts: string[]; link?: (number: string) => string; page?: string };

export const COURIERS: Courier[] = [
  { name: "India Post", hosts: ["indiapost.gov.in"], page: "https://www.indiapost.gov.in/" },
  { name: "DTDC", hosts: ["dtdc.com", "dtdc.in"], page: "https://www.dtdc.com/track-your-shipment/" },
  { name: "Blue Dart", hosts: ["bluedart.com"], link: (n) => `https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo=${n}` },
  { name: "Delhivery", hosts: ["delhivery.com"], page: "https://www.delhivery.com/tracking" },
  { name: "Professional Couriers", hosts: ["tpcindia.com"], page: "https://www.tpcindia.com/multiple-tracking.aspx" },
  { name: "Xpressbees", hosts: ["xpressbees.com"], link: (n) => `https://www.xpressbees.com/shipment/tracking?awbNo=${n}` },
  { name: "Ekart", hosts: ["ekartlogistics.com", "ekartlogistics.in"], link: (n) => `https://ekartlogistics.com/shipmenttrack/${n}` },
  { name: "Shiprocket", hosts: ["shiprocket.co", "shiprocket.in"], link: (n) => `https://shiprocket.co/tracking/${n}` },
];

const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const byName = (name: string) => COURIERS.find((c) => plain(c.name) === plain(name));
const hasDigits = (s: string) => (s.match(/\d/g)?.length ?? 0) >= 5;

/** Reads whatever staff paste: a number, a link, or the courier's whole message. */
export function readTracking(pasted: string, chosen = ""): { courier: string; tracking: string; url: string } {
  const text = pasted.trim();
  const found = /(?:https?:\/\/|www\.)[^\s<>"']+/i.exec(text)?.[0].replace(/[).,;]+$/, "") ?? "";
  let url: URL | null = null;
  try {
    if (found) url = new URL(found.replace(/^(?:http:\/\/)?(?=www\.)/i, "https://").replace(/^http:/i, "https:"));
  } catch {}
  const host = url?.hostname.replace(/^www\./, "") ?? "";
  const rest = found ? text.replace(found, " ") : text;

  // "DTDC D12345678": the courier's name isn't part of the number.
  const nameless = COURIERS.reduce((t, c) => t.replace(new RegExp(`\\b${c.name.replace(" ", "\\s*")}\\b`, "gi"), " "), rest).trim();
  const joined = nameless.replace(/[\s-]+/g, "");
  const inLink = url && [...[...url.searchParams].filter(([k]) => /track|awb|waybill|cn|consign|num|^id$/i.test(k)).map(([, v]) => v), ...url.pathname.split("/").reverse()].find((v) => /^[A-Za-z0-9]{6,30}$/.test(v) && hasDigits(v));
  const inText =
    /^[A-Za-z0-9]{5,30}$/.test(joined) && hasDigits(joined) ? joined
    : (/(?:awb|tracking|consignment|docket|article|shipment|parcel)[^A-Za-z0-9]*(?:no|number|id)?[^A-Za-z0-9]*([A-Za-z]{0,4}\d{5,20}[A-Za-z]{0,2})\b/i.exec(nameless)?.[1] ?? /\b[A-Za-z]{0,4}\d{6,20}[A-Za-z]{0,2}\b/.exec(nameless)?.[0] ?? "");
  const tracking = (inText || inLink || (url ? "" : text.replace(/\s+/g, " "))).toUpperCase().slice(0, 80);

  const sure = COURIERS.find((c) => c.hosts.some((h) => host === h || host.endsWith(`.${h}`)))?.name ?? (/^[A-Z]{2}\d{9}IN$/.test(tracking) ? "India Post" : undefined);
  const named = COURIERS.find((c) => plain(rest).includes(plain(c.name)))?.name;
  return { courier: sure ?? named ?? byName(chosen)?.name ?? chosen.trim(), tracking, url: url?.href.slice(0, 500) ?? "" };
}

/** Where "Track parcel" goes. `exact` says whether it opens on this parcel or asks for the number. */
export function trackingLink(o: { courier: string; tracking: string; url: string }): { url: string; exact: boolean } | null {
  if (o.url) return { url: o.url, exact: true };
  const c = byName(o.courier);
  if (!c || !o.tracking) return null;
  return c.link ? { url: c.link(encodeURIComponent(o.tracking)), exact: true } : { url: c.page!, exact: false };
}
