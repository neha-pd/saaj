/**
 * Gives the sarees in the database the photos listed in content/products (made by `npm run catalogue`), and nothing else:
 * names, prices, stock and texts stay as they are. Orders keep a small picture of what was bought, so those follow too.
 *   node scripts/photos.mjs && npx wrangler d1 execute saaj --remote --file photos.generated.sql
 */
import { readFileSync, writeFileSync } from "node:fs";

const list = JSON.parse(readFileSync(new URL("../../src/lib/catalogue.generated.json", import.meta.url), "utf8"));
const text = (v) => `'${String(v).replace(/'/g, "''")}'`;
const lines = list.flatMap(({ slug, images }) => [
  `UPDATE sarees SET photos = ${text(JSON.stringify(images))} WHERE slug = ${text(slug)};`,
  `UPDATE order_items SET photo = ${text(images[0].src)} WHERE slug = ${text(slug)} AND photo LIKE '/site/%';`,
]);
writeFileSync(new URL("../photos.generated.sql", import.meta.url), `${lines.join("\n")}\n`);
console.log(`${list.length} sarees`);
