"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { CameraIcon, PlusIcon, SearchIcon } from "@/components/ui/Icons";
import { api, messageOf } from "@/lib/shop-api";
import { CLOTH, Switch, type FullSaree } from "./content-bits";
import { go } from "./Dashboard";
import { SareeEditor } from "./SareeEditor";
import { PageTitle, Problem, button, choice, input, useAction } from "./ui";

/** So many cards at a time: the page stays quick with hundreds of sarees. */
const PAGE = 40;
const FEW = 2;
const SHELVES = {
  all: { name: "All", test: () => true },
  few: { name: "Almost gone", test: (s: FullSaree) => s.stock != null && s.stock > 0 && s.stock <= FEW },
  gone: { name: "Sold out", test: (s: FullSaree) => s.stock === 0 },
  hidden: { name: "Hidden", test: (s: FullSaree) => s.hidden },
} as const;
type Shelf = keyof typeof SHELVES;

export function Sarees({ version, changed, isOwner }: { version: number; changed: () => void; isOwner: boolean }) {
  const params = useSearchParams();
  const open = params.get("saree");
  const adding = params.get("add") === "saree";
  const [sarees, setSarees] = useState<FullSaree[] | null>(null);
  const [search, setSearch] = useState("");
  const [shelf, setShelf] = useState<Shelf>("all");
  const [most, setMost] = useState(PAGE);
  const [problem, setProblem] = useState<string | null>(null);
  /** A change made on a card is already on the screen: no need to fetch every saree again for it. */
  const mine = useRef(false);
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (mine.current) {
      mine.current = false;
      return;
    }
    const stop = new AbortController();
    api<FullSaree[]>("admin/sarees", { signal: stop.signal }).then((s) => (setSarees(s), setProblem(null)), (e) => stop.signal.aborted || setProblem(messageOf(e)));
    return () => stop.abort();
  }, [version]);

  // Coming back from a saree lands on its card again.
  useEffect(() => {
    if (open) last.current = open;
    else if (last.current) {
      document.getElementById(`saree-${last.current}`)?.scrollIntoView({ block: "center" });
      last.current = null;
    }
  }, [open]);

  const replace = useCallback(
    (next: FullSaree) => {
      setSarees((all) => all?.map((s) => (s.slug === next.slug ? next : s)) ?? null);
      mine.current = true;
      changed();
    },
    [changed],
  );

  if (adding || open) {
    const saree = open ? sarees?.find((s) => s.slug === open) : undefined;
    if (open && !saree) return <p className="py-10 text-center text-ink-soft" role="status">{sarees ? "That saree isn't here any more." : "Opening…"}</p>;
    return <SareeEditor key={open ?? "new"} saree={saree} all={sarees ?? []} changed={changed} isOwner={isOwner} />;
  }

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = sarees?.filter((s) => words.every((w) => [s.name, s.code, s.fabric, s.weave, ...s.colours.map((c) => c.name)].join(" ").toLowerCase().includes(w)));
  const list = found?.filter(SHELVES[shelf].test);

  return (
    <div>
      <PageTitle title="Sarees" line={sarees ? `${sarees.filter((s) => !s.hidden).length} on the website, ${sarees.filter((s) => s.hidden).length} hidden` : undefined}>
        <label className="dh-find">
          <span className="sr-only">Search sarees</span>
          <SearchIcon size={22} />
          <input type="search" placeholder="Name, colour, fabric or code" value={search} onChange={(e) => (setSearch(e.target.value), setMost(PAGE))} className={`${input} !pl-12`} />
        </label>
        <button type="button" className={`${button.primary} shrink-0`} onClick={() => go({ add: "saree", saree: null })}>
          <PlusIcon size={20} /> Add a saree
        </button>
      </PageTitle>
      <div role="group" aria-label="Show" className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(SHELVES) as Shelf[]).map((k) => (
          <button key={k} type="button" aria-pressed={shelf === k} className={choice(shelf === k)} onClick={() => (setShelf(k), setMost(PAGE))}>
            {SHELVES[k].name}
            {found && <span className="ml-2 font-normal">{found.filter(SHELVES[k].test).length}</span>}
          </button>
        ))}
      </div>
      <Problem>{problem}</Problem>
      {!list ? (
        !problem && <p className="py-10 text-center text-ink-soft" role="status">Loading sarees…</p>
      ) : (
        <>
          {list.length === 0 && (
            <p className="mb-4 rounded-xl bg-white px-5 py-8 text-center text-ink-soft">
              {search ? `Nothing matches “${search}”.` : { all: "No sarees yet. Add the first one.", few: "Nothing is running out.", gone: "Nothing is sold out.", hidden: "Nothing is hidden." }[shelf]}
            </p>
          )}
          <ul className="dh-shelf">
            {list.slice(0, most).map((s) => (
              <SareeCard key={s.slug} saree={s} onChange={replace} />
            ))}
            {shelf === "all" && !search && (
              <li>
                <button type="button" className="dh-addcard h-full w-full" onClick={() => go({ add: "saree", saree: null })}>
                  <CameraIcon size={44} /> Add a saree
                </button>
              </li>
            )}
          </ul>
          {list.length > most && (
            <button type="button" className={`${button.quiet} mt-6 w-full sm:w-auto`} onClick={() => setMost((n) => n + PAGE)}>
              Show more ({list.length - most} left)
            </button>
          )}
        </>
      )}
    </div>
  );
}

const SareeCard = memo(function SareeCard({ saree: s, onChange }: { saree: FullSaree; onChange: (s: FullSaree) => void }) {
  const { busy, problem, run } = useAction();
  const save = (body: Partial<FullSaree>) => run(async () => onChange(await api<FullSaree>(`admin/sarees/${s.slug}`, { method: "PATCH", body })));
  return (
    <li id={`saree-${s.slug}`} className={`dh-sr [contain-intrinsic-size:auto_440px] [content-visibility:auto] ${s.hidden ? "dh-off" : ""}`}>
      <button type="button" className="dh-ph bg-ivory-200" onClick={() => go({ saree: s.slug })} aria-label={`Change ${s.name}`}>
        {s.photos[0] ? <Image src={s.photos[0].src} alt="" fill sizes="(min-width: 800px) 280px, 112px" className={CLOTH} /> : <span className="grid h-full place-items-center text-ink-soft">No photo</span>}
      </button>
      <div className="dh-bd">
        <button type="button" className="min-h-11 text-left" onClick={() => go({ saree: s.slug })}>
          <h3>{s.name}</h3>
          <span className="block text-[0.95rem] text-ink-soft">{[s.fabric, s.code].filter(Boolean).join(", ") || " "}</span>
        </button>
        <div className="dh-pair !items-end max-[799px]:!grid-cols-[minmax(0,1fr)_7.25rem]">
          <PriceBox saree={s} busy={busy} onPrice={(price) => void save({ price })} />
          <Pieces saree={s} onChange={onChange} onCount={() => void save({ stock: 1 })} />
        </div>
        <Switch on={!s.hidden} label={s.hidden ? (s.photos.length ? "Hidden" : "Hidden, needs a photo") : "On the website"} disabled={busy || (s.hidden && !s.photos.length)} onChange={(on) => void save({ hidden: !on })} />
        <Problem>{problem}</Problem>
      </div>
    </li>
  );
});

/** Type a price and press Enter or tap away: it is saved. Emptying the box or Escape brings the old price back ("Price on request" is chosen on the saree's own page). */
function PriceBox({ saree: s, busy, onPrice }: { saree: FullSaree; busy: boolean; onPrice: (price: number) => void }) {
  return (
    <label>
      <span className="field-label !mb-1 !text-[0.95rem]">Price</span>
      <span className="dh-pr block">
        <input
          // A new price from elsewhere replaces what the box shows.
          key={s.price}
          inputMode="numeric"
          defaultValue={s.price ?? ""}
          placeholder="Ask"
          maxLength={8}
          disabled={busy}
          aria-label={`Price of ${s.name} in rupees`}
          className={`${input} block !min-h-11.5 !py-1 !pr-1 !pl-7 !font-bold`}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.currentTarget.value = String(s.price ?? "");
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            const typed = Number(e.target.value.replace(/\D/g, ""));
            if (typed && typed !== s.price) onPrice(typed);
            else e.target.value = String(s.price ?? "");
          }}
        />
      </span>
    </label>
  );
}

/** Taps show at once and go to the shop together a moment later, so five quick taps are one change. */
function Pieces({ saree: s, onChange, onCount }: { saree: FullSaree; onChange: (s: FullSaree) => void; onCount: () => void }) {
  const [by, setBy] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const send = useCallback(() => {
    clearTimeout(timer.current);
    const change = waiting.current;
    waiting.current = 0;
    if (change) {
      api<FullSaree>(`admin/sarees/${s.slug}/stock`, { body: { change } }).then(
        (next) => (onChange(next), setBy(waiting.current)),
        (e) => (setProblem(messageOf(e)), setBy(waiting.current)),
      );
    } else setBy(0);
  }, [s.slug, onChange]);
  // Leaving the page right after a tap must not lose it.
  useEffect(() => () => void (waiting.current && send()), [send]);

  if (s.stock == null) {
    return (
      <button type="button" className="min-h-11.5 px-1 font-semibold underline underline-offset-4" onClick={onCount}>
        Count pieces
      </button>
    );
  }
  const now = Math.max(0, s.stock + by);
  const tap = (n: 1 | -1) => {
    if (now + n < 0) return;
    setProblem(null);
    waiting.current += n;
    setBy((x) => x + n);
    clearTimeout(timer.current);
    timer.current = setTimeout(send, 700);
  };
  return (
    <div>
      <span className="field-label !mb-1 !text-[0.95rem]">Pieces</span>
      <div className={`dh-count max-[799px]:!grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] ${now === 0 ? "dh-zero" : now <= FEW ? "dh-lowc" : ""}`} role="group" aria-label={`Pieces of ${s.name}`}>
        <button type="button" disabled={now === 0} onClick={() => tap(-1)} aria-label="One less" className="disabled:opacity-35">−</button>
        <output aria-live="polite" className="pt-0.75">{now}</output>
        <button type="button" onClick={() => tap(1)} aria-label="One more">+</button>
      </div>
      {problem && <p role="alert" className="field-error">{problem}</p>}
    </div>
  );
}
