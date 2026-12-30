const n = (x: number) => x.toLocaleString("en-IN");
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** One bar a day. With 30 of them only a few get a name, so nothing runs together. */
export function Daily({ days, words }: { days: { day: string; count: number }[]; /** One and many: ["visit", "visits"] */ words: [string, string] }) {
  const most = Math.max(1, ...days.map((d) => d.count));
  const long = days.length > 7;
  // About five names under the bars, however many days there are.
  const step = days.length > 31 ? 21 : 7;
  return (
    <ol className={`dh-vbars list-none ${days.length > 31 ? "!gap-px" : long ? "!gap-[3px]" : ""}`}>
      {days.map((d, i) => {
        const at = new Date(`${d.day}T00:00:00Z`);
        const today = i === days.length - 1;
        return (
          <li key={d.day} title={`${date.format(at)}: ${n(d.count)} ${words[d.count === 1 ? 0 : 1]}`} className="flex h-full min-w-0 flex-col justify-end text-center text-[0.9rem] font-semibold text-ink-soft">
            {!long && <b className="text-ink">{d.count ? n(d.count) : ""}</b>}
            <i style={{ "--v": `${Math.max(3, Math.round((d.count / most) * 118))}px` } as React.CSSProperties} />
            <span className={long ? "relative h-6" : ""}>
              {long ? (i % step === 0 || today) && <span className={`absolute top-0.5 whitespace-nowrap ${today ? "right-0" : "left-0"}`}>{today ? "Today" : i > days.length - step ? "" : date.format(at)}</span> : today ? "Today" : weekday.format(at)}
            </span>
            <span className="sr-only">{n(d.count)} {words[d.count === 1 ? 0 : 1]}</span>
          </li>
        );
      })}
    </ol>
  );
}
