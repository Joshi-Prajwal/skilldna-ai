// Performance budget for the production build (docs/design/DESIGN_PLAN.md, section 8.2).
// Run by `npm run build` after Vite. Exits with an error if a budget is exceeded.
//
//   node scripts/check-budget.mjs            check dist/
//   node scripts/check-budget.mjs --report   print the table and never fail
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = join(process.cwd(), "dist");
const ASSETS = join(DIST, "assets");
const KB = 1024;
const reportOnly = process.argv.includes("--report");

const BUDGET = {
  fontsTotal: 150 * KB,       // every font file together (already compressed, so raw size)
  fontsPreloaded: 2,          // at most two font files preloaded
  landingFirstLoad: 170 * KB, // gzip: the JS and CSS the landing page needs before it is usable
  routeChunk: 45 * KB,        // gzip: any one page's own code
  chartsChunk: 105 * KB,      // gzip: Recharts, loaded only on pages with charts
};

const files = readdirSync(ASSETS).map((name) => {
  const path = join(ASSETS, name);
  const raw = statSync(path).size;
  const gzip = /\.(js|css)$/.test(name) ? gzipSync(readFileSync(path)).length : raw;
  return { name, raw, gzip };
});
const html = readFileSync(join(DIST, "index.html"), "utf8");
const kb = (bytes) => `${(bytes / KB).toFixed(1)} kB`;
const find = (pattern) => files.filter((f) => pattern.test(f.name));

const fonts = find(/\.woff2?$/);
const fontsTotal = fonts.reduce((sum, f) => sum + f.raw, 0);
const preloadedFonts = (html.match(/<link[^>]+rel="preload"[^>]+as="font"/g) || []).length;
const externalFonts = /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html + find(/\.css$/).map((f) => readFileSync(join(ASSETS, f.name), "utf8")).join(""));

// What index.html itself pulls in: the entry script, its preloaded chunks, and the stylesheet.
const entryNames = [...html.matchAll(/(?:src|href)="[^"]*\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const entry = files.filter((f) => entryNames.includes(f.name));
// Plus the landing page's own lazy chunk and what it imports statically.
const landing = find(/^Landing-.*\.js$/);
const landingImports = landing.flatMap((f) => [...readFileSync(join(ASSETS, f.name), "utf8").matchAll(/from"\.\/([^"]+\.js)"/g)].map((m) => m[1]));
const firstLoadFiles = [...new Map([...entry, ...landing, ...files.filter((f) => landingImports.includes(f.name))].map((f) => [f.name, f])).values()];
const landingFirstLoad = firstLoadFiles.reduce((sum, f) => sum + f.gzip, 0);

const ROUTES = /^(Landing|Login|Dashboard|Plan|Daily|MockExam|Profile|Report|Onboarding|Admin|DesignGuide)-.*\.js$/;
const routeChunks = find(ROUTES);
const largestRoute = routeChunks.reduce((max, f) => (f.gzip > max.gzip ? f : max), { name: "-", gzip: 0 });
// The chunk that holds Recharts, whatever the bundler named it: the one containing its CSS class names.
const charts = files.filter((f) => /\.js$/.test(f.name) && readFileSync(join(ASSETS, f.name), "utf8").includes("recharts-wrapper"));
const chartsChunk = charts.reduce((sum, f) => sum + f.gzip, 0);
const chartsOnFirstLoad = charts.some((f) => firstLoadFiles.includes(f));

const rows = [
  ["Fonts, all files", kb(fontsTotal), `<= ${kb(BUDGET.fontsTotal)}`, fontsTotal <= BUDGET.fontsTotal],
  ["Fonts preloaded", String(preloadedFonts), `<= ${BUDGET.fontsPreloaded}`, preloadedFonts <= BUDGET.fontsPreloaded],
  ["Fonts from a third party", externalFonts ? "yes" : "none", "none", !externalFonts],
  ["Landing first load (gzip)", kb(landingFirstLoad), `<= ${kb(BUDGET.landingFirstLoad)}`, landingFirstLoad <= BUDGET.landingFirstLoad],
  [`Largest page chunk (gzip): ${largestRoute.name.replace(/-.*/, "")}`, kb(largestRoute.gzip), `<= ${kb(BUDGET.routeChunk)}`, largestRoute.gzip <= BUDGET.routeChunk],
  ["Charts chunk (gzip)", kb(chartsChunk), `<= ${kb(BUDGET.chartsChunk)}`, chartsChunk <= BUDGET.chartsChunk],
  ["Charts on the landing page", chartsOnFirstLoad ? "yes" : "no", "no", !chartsOnFirstLoad],
];

console.log("\nPerformance budget");
for (const [label, value, limit, ok] of rows) {
  console.log(`  ${ok ? "ok  " : "OVER"}  ${label.padEnd(44)} ${value.padStart(10)}   ${limit}`);
}
console.log(`  landing first load = ${firstLoadFiles.map((f) => `${f.name.replace(/-[\w-]{8}\./, ".")} ${kb(f.gzip)}`).join(" + ")}`);
console.log(`  fonts = ${fonts.map((f) => `${f.name.replace(/-[\w-]{8}\./, ".")} ${kb(f.raw)}`).join(" + ")}\n`);

const over = rows.filter((row) => !row[3]);
if (over.length && !reportOnly) {
  console.error(`Budget exceeded: ${over.map((row) => row[0]).join("; ")}`);
  process.exit(1);
}
