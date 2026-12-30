/** The code from a voucher's link (shopsaaj.com/?code=…), kept in this browser until it is used at checkout. */
const KEY = "saaj.code.v1";

export function savedCode() {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
export function saveCode(code: string) {
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    // A browser that keeps nothing: the customer types the code at checkout.
  }
}
