import { SHOP_ON } from "./shop-api";

/** Counts visits without cookies and without knowing who. See server/src/visits.ts. */
const TEAM = "saaj.team";
const COUNTED = "saaj.counted";

/** Set on any device that opens the dashboard, so the team's own visits don't count. */
export const thisIsTheTeam = () => {
  try { localStorage.setItem(TEAM, "1"); } catch {}
};

function source() {
  const tagged = new URLSearchParams(window.location.search).get("utm_source")?.toLowerCase() ?? "";
  const host = (() => { try { return document.referrer ? new URL(document.referrer).hostname : ""; } catch { return ""; } })();
  if (host === window.location.hostname) return "direct";
  const from = `${tagged} ${host} ${/Instagram/.test(navigator.userAgent) ? "instagram" : ""}`;
  if (/instagram|\big\b/.test(from)) return "instagram";
  if (/whatsapp|wa\.me/.test(from)) return "whatsapp";
  if (/facebook|fb/.test(from)) return "facebook";
  if (/google|bing|duckduckgo|yahoo/.test(from)) return /google/.test(from) ? "google" : "other";
  if (/mail|newsletter/.test(from)) return "email";
  return host || tagged ? "other" : "direct";
}

/** At most once per visit for the same thing. */
export function count(kind: "visit" | "view" | "bag", slug = "") {
  if (!SHOP_ON) return;
  try {
    if (localStorage.getItem(TEAM) || navigator.webdriver) return;
    const done = JSON.parse(sessionStorage.getItem(COUNTED) ?? "[]") as string[];
    const mark = `${kind}:${slug}`;
    if (done.includes(mark)) return;
    sessionStorage.setItem(COUNTED, JSON.stringify([...done, mark]));
    navigator.sendBeacon("/api/seen", new Blob([JSON.stringify(kind === "visit" ? { kind, from: source() } : { kind, slug })], { type: "application/json" }));
  } catch {
    // Private windows can refuse storage. Then the visit simply isn't counted.
  }
}
