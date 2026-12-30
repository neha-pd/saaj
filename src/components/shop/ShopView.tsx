"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { searchProducts } from "@/components/layout/SearchDialog";
import { isSoldOut } from "@/components/product/ProductBits";
import { CloseIcon, FilterIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { Overlay } from "@/components/ui/Overlay";
import { FAMILIES, familiesOf, familyByName, familyOf, type Family } from "@/lib/colours";
import { whatsappLink } from "@/lib/format";
import { priceBands } from "@/lib/home-content";
import { useCatalogue } from "@/lib/live-catalogue";
import { collections, type Product } from "@/lib/products";
import { useHome } from "@/lib/site-content";
import { clothStyle } from "./ColourPicker";
import { SareeGrid } from "./SareeGrid";

const SORTS = [
  { id: "popular", label: "Featured" },
  { id: "newest", label: "Newest first" },
  { id: "price-asc", label: "Price, low to high" },
  { id: "price-desc", label: "Price, high to low" },
] as const;

const KEYS = ["colour", "fabric", "price", "collection"] as const;
type Key = (typeof KEYS)[number];
type Option = { value: string; label: string; count: number };

const PLAIN = "Handloom";
const NO_FABRIC = "Not listed yet";
/** Sarees whose fabric is only known as "Handloom" sit under a clearer name, after the real fabrics. */
const fabricOf = (p: Product) => p.fabric ?? NO_FABRIC;
const fabricLabel = (f: string) => (f === PLAIN ? "Other handloom" : f);
const lastFabrics = [PLAIN, NO_FABRIC];
const main = (p: Product) => p.colours[0] && familyOf(p.colours[0]);
const words = (n: number) => `${n} ${n === 1 ? "saree" : "sarees"}`;

function sortSarees(list: Product[], sort: string) {
  const price = (dir: 1 | -1) => (a: Product, b: Product) => (a.price == null ? 1 : b.price == null ? -1 : (a.price - b.price) * dir);
  const by = sort === "newest" ? (a: Product, b: Product) => a.listedOrder - b.listedOrder : sort === "price-asc" ? price(1) : sort === "price-desc" ? price(-1) : (a: Product, b: Product) => a.rank - b.rank;
  // Sold out sarees come after the ones that can be bought, in every order.
  return [...list].sort((a, b) => Number(isSoldOut(a)) - Number(isSoldOut(b)) || by(a, b));
}

/** All sarees, with filters that live in the address: links, Back and reloads keep them. */
export function ShopView() {
  const params = useSearchParams();
  const { products } = useCatalogue();
  const { low, high } = useHome();
  const bands = useMemo(() => priceBands({ low, high }), [low, high]);
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  const box = useRef<HTMLDivElement>(null);
  const settled = useRef<(() => void) | null>(null);

  const sort = params.get("sort") ?? "popular";
  const query = params.get("q") ?? "";
  const picked = useMemo(
    () => ({
      // Also understands a shade's own name, as in older links: "Rani Pink" opens Pink.
      colour: [...new Set(params.getAll("colour").flatMap((c) => FAMILIES.find((f) => f.name === c)?.name ?? familyByName(c) ?? []))] as string[],
      fabric: params.getAll("fabric"),
      price: params.getAll("price").filter((id) => id === "on-request" || bands.some((b) => b.id === id)),
      collection: params.getAll("collection").filter((slug) => collections.some((c) => c.slug === slug)),
    }),
    [params, bands],
  );

  const colours = useMemo(() => familiesOf(products, "main"), [products]);
  const options = useMemo(() => {
    const count = (test: (p: Product) => boolean) => products.filter(test).length;
    const fabrics = [...new Set(products.map(fabricOf))].map((f) => ({ value: f, label: fabricLabel(f), count: count((p) => fabricOf(p) === f) }));
    return {
      fabric: fabrics.sort((a, b) => lastFabrics.indexOf(a.value) - lastFabrics.indexOf(b.value) || b.count - a.count || a.label.localeCompare(b.label)),
      price: [...bands.map((b) => ({ value: b.id, label: b.label, count: count((p) => p.price != null && b.test(p.price)) })), { value: "on-request", label: "Price on request", count: count((p) => p.price == null) }].filter((o) => o.count),
      collection: collections.map((c) => ({ value: c.slug, label: c.name, count: count((p) => p.collections.includes(c.slug)) })).filter((o) => o.count),
    } satisfies Record<string, Option[]>;
  }, [products, bands]);

  const results = useMemo(() => {
    const { colour, fabric, price, collection } = picked;
    const pool = query.trim() ? searchProducts(query, products) : products;
    const list = pool.filter(
      (p) =>
        (!colour.length || p.colours.some((c) => colour.includes(familyOf(c)))) &&
        (!fabric.length || fabric.includes(fabricOf(p))) &&
        (!price.length || price.some((id) => (id === "on-request" ? p.price == null : p.price != null && bands.find((b) => b.id === id)!.test(p.price)))) &&
        (!collection.length || p.collections.some((c) => collection.includes(c))),
    );
    const sorted = sortSarees(list, sort);
    // Pink sarees before navy ones with a pink border.
    return colour.length && sort === "popular" ? sorted.sort((a, b) => Number(!colour.includes(main(a) ?? "")) - Number(!colour.includes(main(b) ?? ""))) : sorted;
  }, [products, picked, query, sort, bands]);

  /** Names the cards on screen, so the browser can slide each one to its new place. */
  const nameCards = (on: boolean) =>
    box.current?.querySelectorAll<HTMLElement>(".sj-card").forEach((card, i) => {
      const { top, bottom } = card.getBoundingClientRect();
      card.style.viewTransitionName = on && i < 40 && bottom > -100 && top < window.innerHeight + 300 ? `saree-${card.dataset.card}` : "";
    });

  const update = (mutate: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(window.location.search);
    mutate(next);
    const change = () => window.history.replaceState(null, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
    const still = sheet || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return change();
    nameCards(true);
    const move = document.startViewTransition(
      () =>
        new Promise<void>((done) => {
          settled.current = done;
          change();
          setTimeout(done, 400);
        }),
    );
    void move.finished.finally(() => nameCards(false));
  };
  useLayoutEffect(() => {
    if (!settled.current) return;
    nameCards(true);
    settled.current();
    settled.current = null;
  }, [results]);

  const toggle = (key: Key, value: string) =>
    update((next) => {
      const now = picked[key];
      next.delete(key);
      (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]).forEach((v) => next.append(key, v));
    });
  const clear = () => update((next) => [...KEYS, "q"].forEach((k) => next.delete(k)));

  const chips: { key: Key | "q"; value: string; label: string }[] = [
    ...(query ? [{ key: "q" as const, value: query, label: `“${query}”` }] : []),
    ...picked.colour.map((value) => ({ key: "colour" as const, value, label: value })),
    ...picked.fabric.map((value) => ({ key: "fabric" as const, value, label: fabricLabel(value) })),
    ...picked.price.map((value) => ({ key: "price" as const, value, label: bands.find((b) => b.id === value)?.label ?? "Price on request" })),
    ...picked.collection.map((value) => ({ key: "collection" as const, value, label: collections.find((c) => c.slug === value)!.name })),
  ];

  const group = (key: "fabric" | "price" | "collection", title: string) =>
    options[key].length > 0 && (
      <div className="sj-fgroup" role="group" aria-label={title}>
        <h3>{title}</h3>
        {options[key].map((o) => (
          <button key={o.value} type="button" className="sj-tick" aria-pressed={picked[key].includes(o.value)} onClick={() => toggle(key, o.value)}>
            <i aria-hidden />
            {o.label}
            <span>
              {o.count}
              <span className="sr-only"> {o.count === 1 ? "saree" : "sarees"}</span>
            </span>
          </button>
        ))}
      </div>
    );
  const filters = (
    <>
      {colours.length > 0 && (
        <div className="sj-fgroup" role="group" aria-label="Colour">
          <h3>Colour</h3>
          <div className="sj-sws">
            {colours.map(({ name }) => (
              <button key={name} type="button" className="sj-dot" style={clothStyle(name as Family)} aria-pressed={picked.colour.includes(name)} onClick={() => toggle("colour", name)}>
                <i aria-hidden />
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      {group("fabric", "Fabric")}
      {group("price", "Price")}
      {group("collection", "Collection")}
    </>
  );

  const sortField = (id: string, className = "") => (
    <span className={className}>
      <label htmlFor={id} className="sr-only">
        Sort sarees
      </label>
      <select id={id} className="field !font-semibold" value={sort} onChange={(e) => update((next) => (e.target.value === "popular" ? next.delete("sort") : next.set("sort", e.target.value)))}>
        {SORTS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </span>
  );

  return (
    <div className="sj-shop">
      <div className="sj-top">
        <h1>All sarees</h1>
        {products.length > 0 && sortField("sort", "w-60 max-[899px]:hidden")}
      </div>
      <div className={products.length ? "sj-sortbar" : "hidden"}>
        <button type="button" onClick={() => setSheet(true)}>
          <FilterIcon size={20} /> Filter
          {chips.length > 0 && <span className="grid size-6 place-items-center rounded-full bg-rose-600 pt-0.5 text-sm leading-none text-white">{chips.length}</span>}
        </button>
        {sortField("sort-small")}
      </div>

      <div className="sj-two">
        <aside className="sj-filters" aria-label="Filters">
          {filters}
        </aside>
        <div ref={box}>
          <p className="sj-count" role="status">
            {results.length === products.length ? words(results.length) : `${words(results.length)} of ${products.length}`}
          </p>
          {chips.length > 0 && (
            <div className="sj-chips" role="group" aria-label="Chosen filters">
              {chips.map((c) => (
                <button key={c.key + c.value} type="button" onClick={() => (c.key === "q" ? update((next) => next.delete("q")) : toggle(c.key, c.value))} aria-label={`Take off ${c.label}`}>
                  {c.label} <CloseIcon />
                </button>
              ))}
              <button type="button" className="sj-clear" onClick={clear}>
                Clear all
              </button>
            </div>
          )}
          {results.length > 0 ? (
            <SareeGrid products={results} ask={picked.colour.length === 1 ? `${picked.colour[0].toLowerCase()} ` : ""} />
          ) : (
            <div className="sj-empty">
              <h2>{products.length ? "No saree matches all of that" : "New sarees are on their way"}</h2>
              <p>{products.length ? "Take one filter off, or ask us for it on WhatsApp." : "There is nothing in the shop right now. Message us and we’ll tell you when they come."}</p>
              <div className="flex flex-wrap gap-3">
                {products.length > 0 && (
                  <button type="button" onClick={clear} className="btn-primary">
                    Clear filters
                  </button>
                )}
                <a href={whatsappLink("Hello SAAJ! I'm looking for a saree. ")} target="_blank" rel="noopener noreferrer" className={products.length ? "btn-outline" : "btn-primary"}>
                  <WhatsAppIcon size={19} /> Ask on WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      <Overlay open={sheet} onClose={closeSheet} label="Filters" variant="bottom">
        <div className="sj-sheet">
          <h2>Filter</h2>
          {filters}
          <div className="sj-sheetend">
            <button type="button" onClick={clear} className="btn-outline" disabled={!chips.length}>
              Clear all
            </button>
            <button type="button" onClick={closeSheet} className="btn-primary">
              Show {words(results.length)}
            </button>
          </div>
        </div>
      </Overlay>
    </div>
  );
}
