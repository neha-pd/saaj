/**
 * Image loader for the exported site (there is no image server).
 * - /site/<name>.webp  our own pictures, saved at the widths below by `npm run images`
 * - anything else      served as it is; ?w= lets the backend send the small copy of an uploaded photo
 */
export const SITE_WIDTHS = [480, 640, 828, 1200, 1920];

export default function staticLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  if (src.startsWith("/site/") && src.endsWith(".webp")) {
    const w = SITE_WIDTHS.find((x) => x >= width) ?? SITE_WIDTHS[SITE_WIDTHS.length - 1];
    return `${base}${src.slice(0, -5)}-${w}.webp`;
  }
  return `${src.startsWith("/") ? base : ""}${src}?w=${width}`;
}
