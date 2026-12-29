/**
 * Turns the big source pictures into small, fast ones for the site.
 *   npm run images            reads ../model-photos/site-set/raw/*.png, writes public/site/
 * Each picture is saved at every width in src/lib/image-loader.ts, so a phone never downloads a desktop file.
 */
import { mkdirSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const WIDTHS = [480, 640, 828, 1200, 1920]; // keep in step with SITE_WIDTHS
const from = process.argv[2] ?? fileURLToPath(new URL("../../model-photos/site-set/raw/", import.meta.url));
const to = fileURLToPath(new URL("../public/site/", import.meta.url));
mkdirSync(to, { recursive: true });

for (const file of readdirSync(from).filter((f) => f.endsWith(".png"))) {
  const name = file.slice(0, -4);
  const sizes = await Promise.all(
    [...WIDTHS.map((w) => [`${name}-${w}`, w]), [name, 1200]].map(([out, width]) =>
      sharp(`${from}/${file}`).resize({ width, withoutEnlargement: true }).webp({ quality: name.startsWith("c-") ? 56 : 72, effort: 6 }).toFile(`${to}${out}.webp`),
    ),
  );
  console.log(name.padEnd(18), sizes.slice(0, 4).map((s) => `${s.width}px ${Math.round(s.size / 1024)}KB`).join("  "));
}
