/**
 * Turns one typed line into a poster's details, e.g.
 * "Stall 70 at Krantivira Maidan Ponda, 9 to 12 Jan, 11am to 8pm".
 * Anything it can't read is left for the person to fill in.
 */
export type QuickEvent = { place?: string; timing?: string; startsOn?: string; endsOn?: string; highlight?: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const month = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const join = "\\s*(?:-|–|to|till|until)\\s*";
const nth = "(\\d{1,2})(?:st|nd|rd|th)?";

export function readEvent(line: string, today = new Date()): QuickEvent {
  let text = ` ${line} `;
  const found: QuickEvent = {};
  const take = (re: RegExp) => {
    const m = re.exec(text);
    if (m) text = text.replace(m[0], " , ");
    return m;
  };
  // A date already past this year means next year.
  const date = (d: string, m: string) => {
    const at = new Date(Date.UTC(today.getFullYear(), MONTHS.indexOf(m.slice(0, 3).toLowerCase()), Number(d)));
    if (at.getTime() < today.getTime() - 2 * 86_400_000) at.setUTCFullYear(at.getUTCFullYear() + 1);
    return at.toISOString().slice(0, 10);
  };

  const time = take(new RegExp(`\\b(\\d{1,2}(?:[:.]\\d{2})?)\\s*(am|pm)?${join}(\\d{1,2}(?:[:.]\\d{2})?)\\s*(am|pm)\\b`, "i"));
  if (time) found.timing = `${time[1]} ${(time[2] ?? (Number(time[1]) >= 8 && Number(time[1]) < 12 ? "am" : "pm")).toLowerCase()} to ${time[3]} ${time[4].toLowerCase()}`;

  let m = take(new RegExp(`\\b${nth}\\s*${month}${join}${nth}\\s*${month}\\b`, "i")); // 28 Oct to 1 Nov
  if (m) [found.startsOn, found.endsOn] = [date(m[1], m[2]), date(m[3], m[4])];
  else if ((m = take(new RegExp(`\\b${nth}${join}${nth}\\s*(?:of\\s+)?${month}\\b`, "i")))) [found.startsOn, found.endsOn] = [date(m[1], m[3]), date(m[2], m[3])]; // 9 to 12 Jan
  else if ((m = take(new RegExp(`\\b${month}\\s*${nth}${join}${nth}\\b`, "i")))) [found.startsOn, found.endsOn] = [date(m[2], m[1]), date(m[3], m[1])]; // Jan 9-12
  else if ((m = take(new RegExp(`\\b(?:till|until|upto|up to)\\s+${nth}\\s*${month}\\b`, "i")))) found.endsOn = date(m[1], m[2]); // till 14 Jan
  else if ((m = take(new RegExp(`\\b${nth}\\s*${month}\\b`, "i")))) found.startsOn = found.endsOn = date(m[1], m[2]); // 9 Jan

  if ((m = take(/\bstall\s*(?:no\.?|number|#)?\s*(\d+[a-z]?)\b/i))) found.highlight = `Stall ${m[1].toUpperCase()}`;
  else if ((m = take(/\b(\d{1,2})\s*%\s*off\b/i))) found.highlight = `${m[1]}% off`;

  const rest = text.replace(/\s+,/g, ",").split(/,|\bfrom\b|\bon\b/i).map((p) => p.trim()).filter(Boolean);
  const at = rest.map((p) => /(?:^|\b)(?:at|in)\s+(.+)$/i.exec(p)?.[1]).find(Boolean) ?? rest.find((p) => /[A-Za-z]{3}/.test(p) && !/^(we|our|a|an|the|exhibition|stall|sale|expo|till|until|this|next|every)\b|\b(sale|offers?|off|collection|launch)$/i.test(p));
  if (at) found.place = [at, ...rest.slice(rest.findIndex((p) => p.includes(at)) + 1).filter((p) => /^[A-Za-z .]{3,}$/.test(p))].join(", ").trim();
  return found;
}
