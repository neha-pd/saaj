/**
 * Runs after `npm run build:live`. Moves the small "reload if one of our files is missing" script
 * (src/lib/fresh-start.ts) to the very top of every page, so it is listening before any file can fail.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

let moved = 0;
for (const file of readdirSync("out", { recursive: true }).filter((f) => f.endsWith(".html"))) {
  const html = readFileSync(`out/${file}`, "utf8");
  const script = /<script>addEventListener\("error",function\(e\)[\s\S]*?<\/script>/.exec(html)?.[0];
  const charset = /<meta charSet="utf-8"\/?>/i.exec(html)?.[0];
  if (!script || !charset || html.indexOf(charset) > 200) continue;
  writeFileSync(`out/${file}`, html.replace(script, "").replace(charset, () => charset + script));
  moved++;
}
console.log(`safety script first on ${moved} pages`);
if (!moved) process.exit(1);
