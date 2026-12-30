/**
 * Product catalogue.
 *
 * Sarees live in content/products/<slug>.json and are edited through the /admin
 * page (Sveltia CMS). scripts/build-catalogue.mjs turns them into
 * catalogue.generated.json before every dev/build run.
 *
 * Empty price, fabric, weave, length, blouse piece and care become `null`, which
 * the UI renders as "Details on request" rather than guessing.
 */
import catalogue from "./catalogue.generated.json";

export type ProductImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** SAAJ's own photo of the saree, not a styled one. The page says so on it. */
  own?: boolean;
};

export type Colour = { name: string; hex: string };

export type Product = {
  slug: string;
  name: string;
  /** true while the name is a working title rather than SAAJ's own product name */
  nameIsPlaceholder: boolean;
  /** INR. null = price not yet published ("Price on request"). */
  price: number | null;
  /** The usual price, crossed out beside the selling price. Only sent when it is higher. */
  mrp?: number;
  images: ProductImage[];
  colours: Colour[];
  /** What can be seen in the photograph — no claims about material or origin. */
  description: string;
  fabric: string | null;
  weave: string | null;
  length: string | null;
  blousePiece: string | null;
  care: string | null;
  border?: string | null;
  /** The decorative end of the saree. */
  pallu?: string | null;
  collections: CollectionSlug[];
  /** Lower = more recently posted on Instagram. Used for "Newest". */
  listedOrder: number;
  /** Manual ranking used for "Popularity" until real sales/analytics data exist. */
  rank: number;
  badge?: string;
  instagramUrl?: string;
  /** Pieces left, up to 10. null or missing = not counted, so availability is confirmed personally. */
  left?: number | null;
};

/** Keep in sync with COLLECTIONS in scripts/build-catalogue.mjs and public/admin/config.yml. */
export type CollectionSlug =
  | "new-arrivals"
  | "festive-edit"
  | "zari-and-buti"
  | "embroidered"
  | "everyday-elegance";

export type Collection = {
  slug: CollectionSlug;
  name: string;
  blurb: string;
  image: ProductImage;
};

/**
 * PLACEHOLDER taxonomy, grouped by what is visible in the photographs.
 * Rename / regroup once SAAJ confirms its own collection names.
 */
export const collections: Collection[] = [
  {
    slug: "new-arrivals",
    name: "New Arrivals",
    blurb: "Fresh from the loom and newly restocked.",
    image: {
      src: "/site/s-bigborder-pallu.webp",
      alt: "Royal blue Maheshwari saree, its gold banded pallu open",
      width: 1200,
      height: 1500,
    },
  },
  {
    slug: "festive-edit",
    name: "Festive Edit",
    blurb: "Rich colour and gleaming borders for celebrations.",
    image: {
      src: "/site/poster-navy.webp",
      alt: "Two folded silk sarees by a lit brass lamp, with marigolds",
      width: 1200,
      height: 1800,
    },
  },
  {
    slug: "zari-and-buti",
    name: "Zari & Buti",
    blurb: "Scattered motifs and shimmering borders.",
    image: {
      src: "/site/s-lotuspallu-pallu.webp",
      alt: "Maroon pallu woven with gold lotuses",
      width: 1200,
      height: 1500,
    },
  },
  {
    slug: "embroidered",
    name: "Embroidered",
    blurb: "Thread-work florals with a handmade touch.",
    image: {
      src: "/site/k-embroidered.webp",
      alt: "Stack of folded fabrics with hand-embroidered flowers",
      width: 1200,
      height: 1800,
    },
  },
  {
    slug: "everyday-elegance",
    name: "Everyday Elegance",
    blurb: "Soft drapes for days that deserve grace.",
    image: {
      src: "/site/s-kota-pallu.webp",
      alt: "Indigo Kota doria saree with a hand block print",
      width: 1200,
      height: 1500,
    },
  },
];

/** Built from content/products/*.json by scripts/build-catalogue.mjs (edit sarees at /admin). */
export const products = catalogue as Product[];

export function getProduct(slug: string, list = products) {
  return list.find((p) => p.slug === slug);
}

export function getCollection(slug: string) {
  return collections.find((c) => c.slug === slug);
}

export function productsInCollection(slug: CollectionSlug, list = products) {
  return list.filter((p) => p.collections.includes(slug));
}

export function relatedProducts(product: Product, limit = 4, list = products) {
  const shared = list.filter(
    (p) => p.slug !== product.slug && p.collections.some((c) => product.collections.includes(c)),
  );
  const rest = list.filter((p) => p.slug !== product.slug && !shared.includes(p));
  return [...shared, ...rest].slice(0, limit);
}

export const NOT_SPECIFIED = "Not yet specified";
