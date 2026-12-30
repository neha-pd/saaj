/**
 * The change to the new store (30 Dec 2026), as SQL for a shop that is already running:
 * adds the sarees it doesn't have, gives the others their new photos and details, and ties reels to sarees.
 * Prices, stock, orders and customers that are already there stay as they are. Safe to run twice.
 *   node scripts/new-store.mjs <reel-sarees.json>   →  new-store.generated.sql
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
execFileSync("node", ["scripts/seed.mjs"], { cwd: here });
const inserts = readFileSync(`${here}seed.generated.sql`, "utf8").trim();
const q = (v) => (typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const already = ["midnight-navy-zari-buti-saree", "rani-pink-buti-saree", "peacock-blue-motif-pallu-saree", "lilac-tonal-embroidered-saree"];
const catalogue = JSON.parse(readFileSync(`${here}../src/lib/catalogue.generated.json`, "utf8"));
const updates = already.map((slug) => {
  const p = catalogue.find((c) => c.slug === slug);
  const set = {
    name: p.name, photos: JSON.stringify(p.images), description: p.description, fabric: p.fabric ?? "", border: p.border ?? "", pallu: p.pallu ?? "",
    colours: JSON.stringify(p.colours), collections: JSON.stringify(p.collections), rank: p.rank, name_is_placeholder: 0, updated_at: new Date().toISOString(),
  };
  return `UPDATE sarees SET ${Object.entries(set).map(([k, v]) => `${k} = ${q(v)}`).join(", ")} WHERE slug = ${q(slug)};`;
});
const reels = JSON.parse(readFileSync(process.argv[2], "utf8")).map(([id, slug]) => `UPDATE reels SET saree = ${q(slug)} WHERE id = ${q(id)} AND saree = '';`);
writeFileSync(`${here}new-store.generated.sql`, `${[inserts, ...updates, ...reels].join("\n")}\n`);
console.log(`${inserts.split("\n").length} sarees to add if missing, ${updates.length} to update, ${reels.length} reels → server/new-store.generated.sql`);
