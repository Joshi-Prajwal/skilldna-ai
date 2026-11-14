/* Self-hosted fonts (docs/design/DESIGN_PLAN.md, section 3). */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const fontsCss = readFileSync(join(SRC, "fonts.css"), "utf8");
const indexCss = readFileSync(join(SRC, "index.css"), "utf8");
const indexHtml = readFileSync(join(ROOT, "index.html"), "utf8");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

const faces = [...fontsCss.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@font-face\s*\{([^}]+)\}/g)].map((m) => {
  const body = m[1];
  const get = (prop) => (new RegExp(`${prop}\\s*:\\s*([^;]+);`).exec(body) || [])[1]?.trim();
  return { family: get("font-family")?.replace(/"/g, ""), style: get("font-style"), weight: get("font-weight"),
           display: get("font-display"), src: get("src"), range: get("unicode-range") };
});
const hosted = faces.filter((f) => f.src?.includes("url("));
const files = hosted.map((f) => resolve(dirname(join(SRC, "fonts.css")), /url\("([^"]+)"\)/.exec(f.src)[1]));

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "test" ? [] : sourceFiles(path);
    return /\.(jsx?|css|html)$/.test(name) ? [path] : [];
  });
}

describe("fonts are served from our own origin", () => {
  it("makes no request to a font CDN from any source file", () => {
    const offenders = [...sourceFiles(SRC), join(ROOT, "index.html")]
      .filter((path) => /fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit|fonts\.bunny/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(ROOT.length + 1));
    expect(offenders).toEqual([]);
    expect(indexCss).not.toMatch(/@import\s+url\(/);
    expect(indexHtml).not.toMatch(/<link[^>]+stylesheet[^>]+https?:/);
  });

  it("loads the font file before Tailwind, from the npm packages", () => {
    expect(indexCss.indexOf('@import "./fonts.css"')).toBe(0);
    for (const name of ["@fontsource-variable/space-grotesk", "@fontsource-variable/inter",
                        "@fontsource/ibm-plex-mono", "@fontsource/instrument-serif"]) {
      expect(pkg.dependencies[name], name).toBeDefined();
    }
  });
});

describe("the four families", () => {
  it("declares Space Grotesk, Inter, IBM Plex Mono and the serif accent", () => {
    expect([...new Set(hosted.map((f) => f.family))].sort()).toEqual(["IBM Plex Mono", "Instrument Serif", "Inter", "Space Grotesk"]);
    expect(hosted).toHaveLength(5);
  });

  it("uses variable files for display and body, covering the weights the app uses", () => {
    const grotesk = hosted.find((f) => f.family === "Space Grotesk");
    const inter = hosted.find((f) => f.family === "Inter");
    expect(grotesk.weight).toBe("300 700");
    expect(inter.weight).toBe("100 900");
    expect(grotesk.src).toContain("woff2-variations");
    expect(inter.src).toContain("woff2-variations");
  });

  it("has the serif in italic only, because it is only ever the accent word", () => {
    const serif = hosted.filter((f) => f.family === "Instrument Serif");
    expect(serif).toHaveLength(1);
    expect(serif[0].style).toBe("italic");
    expect(indexCss).toMatch(/\.font-accent\s*\{[^}]*font-style:\s*italic/);
    expect(indexCss).toMatch(/--font-accent:\s*'Instrument Serif'/);
  });

  it("shows text at once and swaps the font in, with the Latin subset only", () => {
    for (const face of hosted) {
      expect(face.display, face.family).toBe("swap");
      expect(face.src, face.family).toMatch(/-latin-[\w-]+\.woff2"\)\s*format\("woff2/);
      expect(face.range, face.family).toMatch(/^U\+0000-00FF/);
    }
  });

  it("keeps the plain family names, so existing styles and charts still match", () => {
    expect(indexCss).toMatch(/--font-display:\s*'Space Grotesk'/);
    expect(indexCss).toMatch(/--font-body:\s*'Inter'/);
    expect(indexCss).toMatch(/--font-mono:\s*'IBM Plex Mono'/);
    expect(fontsCss).not.toMatch(/font-family:\s*"[^"]+ Variable"/);
  });

  it("has a metric-matched fallback for body text, so paragraphs do not jump", () => {
    const fallback = faces.find((f) => f.family === "Inter Fallback");
    expect(fallback.src).toContain('local("Arial")');
    expect(fontsCss).toMatch(/size-adjust:\s*107\.4%/);
    expect(indexCss).toMatch(/--font-body:\s*'Inter',\s*'Inter Fallback'/);
  });
});

describe("font budget", () => {
  it("points at files that exist", () => {
    for (const file of files) expect(existsSync(file), file).toBe(true);
  });

  it("stays under 150 kB for every font file together", () => {
    const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
    expect(total).toBeLessThanOrEqual(150 * 1024);
    expect(total).toBeGreaterThan(60 * 1024); // sanity: these are real fonts, not stubs
  });

  it("preloads at most two files, and the build enforces the budget", () => {
    const config = readFileSync(join(ROOT, "vite.config.js"), "utf8");
    const preloaded = /PRELOADED_FONTS = \[([^\]]+)\]/.exec(config)[1].split(",").map((s) => s.trim()).filter(Boolean);
    expect(preloaded).toHaveLength(2);
    expect(pkg.scripts.build).toContain("check-budget.mjs");
  });
});

describe("the accent is used the way the plan says", () => {
  it("appears on exactly one word of the landing headline", () => {
    const landing = readFileSync(join(SRC, "pages", "Landing.jsx"), "utf8");
    const uses = [...landing.matchAll(/className="[^"]*font-accent[^"]*">([^<]+)</g)].map((m) => m[1].trim());
    expect(uses).toEqual(["verified"]);
  });

  it("is not used on the app's working screens", () => {
    const offenders = sourceFiles(SRC)
      .filter((path) => /\.jsx$/.test(path) && !/Landing\.jsx$|DesignGuide\.jsx$/.test(path))
      .filter((path) => /font-accent/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});
