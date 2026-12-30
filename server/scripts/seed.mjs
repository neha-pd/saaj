/**
 * Turns content/products/*.json (the sarees the old site had) into seed.generated.sql.
 * Run once for a new database. INSERT OR IGNORE: it never overwrites what staff have changed.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const sharp = createRequire(`${root}package.json`)("sharp");
const dir = `${root}content/products/`;
const q = (v) => (v == null || v === "" ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const t = (v) => (v ? q(v) : "''");

const rows = [];
for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const p = JSON.parse(readFileSync(dir + file, "utf8"));
  const photos = await Promise.all(
    (p.images ?? []).map(async (i) => {
      const { width, height } = await sharp(`${root}public${i.src}`).metadata();
      return { src: i.src, alt: i.alt ?? "", width, height, ...(i.own && { own: true }) };
    }),
  );
  rows.push(
    `INSERT OR IGNORE INTO sarees (slug, name, price, stock, description, fabric, weave, length, blouse_piece, care, border, pallu, badge, instagram_url, collections, colours, photos, rank, hidden, name_is_placeholder, added, updated_at) VALUES (` +
      [q(file.replace(/\.json$/, "")), q(p.name), q(p.price), q(p.stock), t(p.description), t(p.fabric), t(p.weave), t(p.length), t(p.blousePiece), t(p.care), t(p.border), t(p.pallu), t(p.badge), t(p.instagramUrl),
        q(JSON.stringify(p.collections ?? [])), q(JSON.stringify(p.colours ?? [])), q(JSON.stringify(photos)), p.featuredOrder ?? 99, p.hidden ? 1 : 0, p.nameIsPlaceholder ? 1 : 0, q(p.added), q(new Date().toISOString())].join(", ") + ");",
  );
}
writeFileSync(new URL("../seed.generated.sql", import.meta.url), rows.join("\n") + "\n");
console.log(`${rows.length} sarees → server/seed.generated.sql`);
