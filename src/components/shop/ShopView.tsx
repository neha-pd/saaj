"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { collections, NOT_SPECIFIED, type Product } from "@/lib/products";
import { FAMILIES, familiesOf, familyByName, familyOf } from "@/lib/colours";
import { useCatalogue } from "@/lib/live-catalogue";
import { ProductCard } from "@/components/product/ProductCard";
import { searchProducts } from "@/components/layout/SearchDialog";
import { Overlay } from "@/components/ui/Overlay";
import { ChevronDownIcon, CloseIcon, FilterIcon, SearchIcon } from "@/components/ui/Icons";

const PRICE_BANDS = [
  { id: "under-5000", label: "Under ₹5,000", test: (p: number) => p < 5000 },
  { id: "5000-10000", label: "₹5,000 – ₹10,000", test: (p: number) => p >= 5000 && p <= 10000 },
  { id: "10000-20000", label: "₹10,000 – ₹20,000", test: (p: number) => p > 10000 && p <= 20000 },
  { id: "over-20000", label: "Above ₹20,000", test: (p: number) => p > 20000 },
  { id: "on-request", label: "Price on request", test: () => false },
] as const;

const SORTS = [
  { id: "popular", label: "Featured" },
  { id: "newest", label: "Newest first" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
] as const;

const quick = (on: boolean) =>
  `flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 whitespace-nowrap transition-colors ${on ? "border-navy-800 bg-navy-800 text-white" : "border-navy-800/20 bg-white text-navy-800 hover:border-navy-800"}`;

type FilterKey = "collection" | "price" | "colour" | "fabric";

const unique = (values: string[]) => [...new Set(values)].sort();

function matchesPrice(p: Product, bands: string[]) {
  if (!bands.length) return true;
  return bands.some((id) =>
    id === "on-request" ? p.price == null : p.price != null && PRICE_BANDS.find((b) => b.id === id)?.test(p.price),
  );
}

function sortProducts(list: Product[], sort: string) {
  const byPrice = (dir: 1 | -1) => (a: Product, b: Product) => {
    // Unpriced items always sort last.
    if (a.price == null) return 1;
    if (b.price == null) return -1;
    return (a.price - b.price) * dir;
  };
  const sorted = [...list];
  switch (sort) {
    case "newest":
      return sorted.sort((a, b) => a.listedOrder - b.listedOrder);
    case "price-asc":
      return sorted.sort(byPrice(1));
    case "price-desc":
      return sorted.sort(byPrice(-1));
    default:
      return sorted.sort((a, b) => a.rank - b.rank);
  }
}

export function ShopView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { products } = useCatalogue();
  const { mainColours, colourOptions, fabricOptions } = useMemo(
    () => ({
      // Buttons come and go with the sarees. A saree's own colour is first in its list; border colours such as gold follow.
      mainColours: familiesOf(products, "main"),
      colourOptions: familiesOf(products, "all"),
      fabricOptions: unique(products.map((p) => p.fabric ?? NOT_SPECIFIED)),
    }),
    [products],
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const closeFilters = useCallback(() => setFiltersOpen(false), []);

  const selected = useMemo(
    () => ({
      collection: params.getAll("collection"),
      price: params.getAll("price"),
      // Also understands a shade's own name, as in older links: "Rani Pink" opens Pink.
      colour: [...new Set(params.getAll("colour").map((c) => FAMILIES.find((f) => f.name === c)?.name ?? familyByName(c) ?? c))] as string[],
      fabric: params.getAll("fabric"),
    }),
    [params],
  );
  const sort = params.get("sort") ?? "popular";
  const query = params.get("q") ?? "";
  const [draftQuery, setDraftQuery] = useState(query);
  // Keep the box in step when the URL's query changes from elsewhere (header search, back button).
  const [syncedQuery, setSyncedQuery] = useState(query);
  if (query !== syncedQuery) {
    setSyncedQuery(query);
    setDraftQuery(query);
  }

  const results = useMemo(() => {
    const pool = query.trim() ? searchProducts(query, products) : products;
    const filtered = pool.filter(
      (p) =>
        (!selected.collection.length || p.collections.some((c) => selected.collection.includes(c))) &&
        matchesPrice(p, selected.price) &&
        (!selected.colour.length || p.colours.some((c) => selected.colour.includes(familyOf(c)))) &&
        (!selected.fabric.length || selected.fabric.includes(p.fabric ?? NOT_SPECIFIED)),
    );
    const sorted = sortProducts(filtered, sort);
    if (!selected.colour.length || sort !== "popular") return sorted;
    // Pink sarees before navy ones with a pink border.
    const own = (p: Product) => (p.colours[0] && selected.colour.includes(familyOf(p.colours[0])) ? 0 : 1);
    return sorted.sort((a, b) => own(a) - own(b));
  }, [products, selected, sort, query]);

  const update = (mutate: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    mutate(next);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const toggle = (key: FilterKey, value: string) =>
    update((next) => {
      const values = key === "colour" ? selected.colour : next.getAll(key);
      next.delete(key);
      (values.includes(value) ? values.filter((v) => v !== value) : [...values, value]).forEach((v) => next.append(key, v));
    });

  const setQuery = (value: string) =>
    update((next) => (value.trim() ? next.set("q", value.trim()) : next.delete("q")));

  const clearAll = () => {
    setDraftQuery("");
    update((next) => (["collection", "price", "colour", "fabric", "q"] as const).forEach((k) => next.delete(k)));
  };

  const activeCount = Object.values(selected).reduce((n, v) => n + v.length, 0) + (query ? 1 : 0);

  // Removable chips for everything currently applied.
  const chips = [
    ...(query ? [{ key: "q", label: `“${query}”`, remove: () => (setDraftQuery(""), setQuery("")) }] : []),
    ...selected.collection.map((v) => ({ key: `c-${v}`, label: collections.find((c) => c.slug === v)?.name ?? v, remove: () => toggle("collection", v) })),
    ...selected.price.map((v) => ({ key: `p-${v}`, label: PRICE_BANDS.find((b) => b.id === v)?.label ?? v, remove: () => toggle("price", v) })),
    ...selected.colour.map((v) => ({ key: `col-${v}`, label: v, remove: () => toggle("colour", v) })),
    ...selected.fabric.map((v) => ({ key: `f-${v}`, label: v, remove: () => toggle("fabric", v) })),
  ];
  const activeCollection = selected.collection.length === 1 ? collections.find((c) => c.slug === selected.collection[0]) : undefined;

  const filters = (
    <div className="divide-y divide-sand-300">
      <form
        role="search"
        className="pb-6"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(draftQuery);
        }}
      >
        <label className="relative block">
          <span className="sr-only">Search sarees</span>
          <input
            type="search"
            value={draftQuery}
            onChange={(e) => {
              setDraftQuery(e.target.value);
              if (!e.target.value) setQuery("");
            }}
            onBlur={() => draftQuery !== query && setQuery(draftQuery)}
            placeholder="Search sarees…"
            className="field !rounded-full pr-12 !pl-5"
          />
          <button type="submit" aria-label="Search" className="absolute inset-y-0 right-1 grid w-11 place-items-center text-navy-800">
            <SearchIcon size={18} />
          </button>
        </label>
      </form>
      <FilterGroup title="Collection" count={selected.collection.length} defaultOpen>
        {collections.map((c) => (
          <Check key={c.slug} label={c.name} checked={selected.collection.includes(c.slug)} onChange={() => toggle("collection", c.slug)} />
        ))}
      </FilterGroup>
      <FilterGroup title="Price" count={selected.price.length} defaultOpen>
        {PRICE_BANDS.map((b) => (
          <Check key={b.id} label={b.label} checked={selected.price.includes(b.id)} onChange={() => toggle("price", b.id)} />
        ))}
      </FilterGroup>
      <FilterGroup title="Colour" count={selected.colour.length} defaultOpen>
        {colourOptions.map(({ name, hex }) => (
          <Check
            key={name}
            label={name}
            swatch={hex}
            checked={selected.colour.includes(name)}
            onChange={() => toggle("colour", name)}
          />
        ))}
      </FilterGroup>
      {fabricOptions.some((f) => f !== NOT_SPECIFIED) && (
        <FilterGroup title="Fabric" count={selected.fabric.length} defaultOpen={selected.fabric.length > 0}>
          {fabricOptions.map((f) => (
            <Check key={f} label={f === NOT_SPECIFIED ? "Not listed yet" : f} checked={selected.fabric.includes(f)} onChange={() => toggle("fabric", f)} />
          ))}
        </FilterGroup>
      )}
      {activeCount > 0 && (
        <div className="pt-5">
          <button type="button" onClick={clearAll} className="link">
            Clear all filters
          </button>
        </div>
      )}
    </div>
  );

  const resultLabel = `${results.length} ${results.length === 1 ? "saree" : "sarees"}`;

  return (
    <div className="container-saaj pb-16 md:pb-24">
      {activeCollection && <p className="-mt-3 mb-5 max-w-xl leading-relaxed text-ink-soft md:-mt-6">{activeCollection.blurb}</p>}

      {/* Colours first: the quickest way to find a saree on a phone. */}
      {mainColours.length > 1 && (
        <div className="rail pb-1" role="group" aria-label="Colour">
          <button type="button" aria-pressed={!selected.colour.length} onClick={() => update((next) => next.delete("colour"))} className={quick(!selected.colour.length)}>
            All colours
          </button>
          {mainColours.map(({ name, hex }) => (
            <button key={name} type="button" aria-pressed={selected.colour.includes(name)} onClick={() => toggle("colour", name)} className={quick(selected.colour.includes(name))}>
              <span aria-hidden className="size-4.5 rounded-full ring-1 ring-navy-800/15" style={{ backgroundColor: hex }} />
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid gap-10 lg:mt-8 lg:grid-cols-[15rem_1fr] lg:gap-12">
        <aside aria-label="Filters" className="hidden lg:block">
          <div className="sticky top-24">{filters}</div>
        </aside>

        <div>
          <div className="sticky top-[4.1rem] z-30 -mx-5 mb-4 bg-ivory-50 px-5 py-2.5 sm:-mx-8 sm:px-8 lg:static lg:mx-0 lg:mb-6 lg:p-0">
            <div className="flex items-center gap-2.5">
              <p className="hidden flex-1 text-ink-soft lg:block" aria-live="polite">
                {resultLabel}
              </p>
              <button type="button" onClick={() => setFiltersOpen(true)} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border border-navy-800/25 bg-white px-4 text-navy-800 lg:hidden">
                <FilterIcon size={19} /> Filter {activeCount > 0 && <span className="grid size-5.5 place-items-center rounded-full bg-rose-600 text-sm text-white">{activeCount}</span>}
              </button>
              <label className="relative flex min-h-12 flex-1 items-center rounded-full border border-navy-800/25 bg-white text-navy-800 lg:flex-none">
                <span className="sr-only">Sort sarees</span>
                <select
                  value={sort}
                  onChange={(e) => update((next) => (e.target.value === "popular" ? next.delete("sort") : next.set("sort", e.target.value)))}
                  className="h-12 w-full cursor-pointer appearance-none rounded-full bg-transparent pr-10 pl-5"
                >
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon size={18} className="pointer-events-none absolute right-4" />
              </label>
            </div>
          </div>

          {chips.length > 0 && (
            <ul className="mb-6 flex flex-wrap items-center gap-2" aria-label="Applied filters">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <button
                    type="button"
                    onClick={chip.remove}
                    className="flex min-h-10 items-center gap-1.5 rounded-full bg-rose-50 pr-3 pl-4 text-[0.95rem] text-navy-800 transition-colors hover:text-rose-600"
                    aria-label={`Remove filter: ${chip.label}`}
                  >
                    {chip.label} <CloseIcon size={15} />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={clearAll} className="link min-h-10 px-2 text-[0.95rem]">
                  Clear all
                </button>
              </li>
            </ul>
          )}

          {results.length ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 md:gap-y-12">
              {results.map((p, i) => (
                <li key={p.slug}>
                  <ProductCard product={p} priority={i < 2} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl bg-rose-50 px-6 py-16 text-center">
              <p className="font-display text-2xl text-navy-800">No sarees match</p>
              <p className="mx-auto mt-2 max-w-xs leading-relaxed text-ink-soft">Try fewer filters, or ask us on WhatsApp. New ones come often.</p>
              <button type="button" onClick={clearAll} className="btn-outline mt-6">
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>

      <Overlay open={filtersOpen} onClose={closeFilters} label="Filters" variant="left">
        <div className="flex min-h-full flex-col">
          <div className="px-6 pt-6 pb-6">
            <h2 className="mb-5 text-[1.9rem]">Filter</h2>
            {filters}
          </div>
          <div className="sticky bottom-0 mt-auto grid grid-cols-2 gap-3 border-t border-sand-300 bg-white px-6 py-4">
            <button type="button" onClick={clearAll} className="btn-outline !px-4" disabled={activeCount === 0}>
              Clear all
            </button>
            <button type="button" onClick={closeFilters} className="btn-primary !px-4">
              Show {resultLabel}
            </button>
          </div>
        </div>
      </Overlay>
    </div>
  );
}

function FilterGroup({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  count: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group py-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
        <span className="text-lg text-navy-800">
          {title}
          {count > 0 && <span className="ml-2 text-rose-600">({count})</span>}
        </span>
        <ChevronDownIcon size={16} className="text-navy-800 transition group-open:rotate-180" />
      </summary>
      <fieldset className="mt-2 space-y-0.5">
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
    </details>
  );
}

function Check({ label, checked, onChange, swatch }: { label: string; checked: boolean; onChange: () => void; swatch?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-ink hover:text-navy-800">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-5 accent-rose-600" />
      {swatch && <span className="size-4.5 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: swatch }} aria-hidden />}
      <span className={checked ? "text-navy-800" : ""}>{label}</span>
    </label>
  );
}
