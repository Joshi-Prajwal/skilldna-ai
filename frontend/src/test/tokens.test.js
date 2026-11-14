/* Design tokens (docs/design/DESIGN_PLAN.md, section 2): the values, and the contrast of every text pair. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");

/** The declarations inside the first block that follows `selector`. */
function block(selector) {
  const start = css.indexOf(selector);
  expect(start, `block ${selector}`).toBeGreaterThan(-1);
  const open = css.indexOf("{", start);
  const close = css.indexOf("\n}", open);
  const body = css.slice(open + 1, close).replace(/\/\*[\s\S]*?\*\//g, "");
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const themeBlock = block("@theme static");
const rootBlock = block("\n:root {");
const darkBlock = block(':root[data-theme="dark"]');
const light = { ...themeBlock, ...rootBlock };
const dark = { ...light, ...darkBlock };

/** A token's final value in a theme, following var() aliases. */
function value(theme, name) {
  let current = theme[name];
  for (let i = 0; i < 5 && current && current.startsWith("var("); i += 1) {
    current = theme[current.slice(4, -1).trim()];
  }
  return current;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(theme, foreground, background) {
  const [a, b] = [value(theme, foreground), value(theme, background)];
  expect(a, foreground).toMatch(/^#[0-9A-Fa-f]{6}$/);
  expect(b, background).toMatch(/^#[0-9A-Fa-f]{6}$/);
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SOURCES = ["resume", "github", "linkedin", "certificate", "gap"];
const AA_TEXT = 4.5;
const AA_UI = 3;

describe("evidence-source palette", () => {
  it("uses exactly the five agreed base colours", () => {
    expect(light["--color-resume"]).toBe("#6C5CE0");
    expect(light["--color-github"]).toBe("#0F9E8E");
    expect(light["--color-linkedin"]).toBe("#2F6FEB");
    expect(light["--color-certificate"]).toBe("#F2A900");
    expect(light["--color-gap"]).toBe("#E85D4C");
  });

  it.each(SOURCES)("%s has a pastel card and a text shade, in both themes", (source) => {
    for (const theme of [light, dark]) {
      for (const suffix of ["", "-soft", "-text"]) {
        expect(value(theme, `--color-${source}${suffix}`), `${source}${suffix}`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
    expect(darkBlock[`--color-${source}`], "the dark theme redefines the base").toBeDefined();
    expect(darkBlock[`--color-${source}-soft`]).toBeDefined();
    expect(darkBlock[`--color-${source}`]).not.toBe(light[`--color-${source}`]);
  });

  it("gives every source a different colour", () => {
    for (const theme of [light, dark]) {
      expect(new Set(SOURCES.map((s) => value(theme, `--color-${s}`))).size).toBe(5);
    }
  });
});

describe("contrast (WCAG AA)", () => {
  it.each(SOURCES)("%s text is readable on the page, on a card and on its own pastel card", (source) => {
    for (const [name, theme] of [["light", light], ["dark", dark]]) {
      for (const background of ["--color-surface", "--color-paper", `--color-${source}-soft`]) {
        const ratio = contrast(theme, `--color-${source}-text`, background);
        expect(ratio, `${name}: ${source}-text on ${background} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(AA_TEXT);
      }
    }
  });

  it.each(SOURCES)("normal text is readable on the %s pastel card", (source) => {
    for (const theme of [light, dark]) {
      expect(contrast(theme, "--color-ink", `--color-${source}-soft`)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrast(theme, "--color-ink-soft", `--color-${source}-soft`)).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it("body text and secondary text are readable on every neutral background", () => {
    for (const theme of [light, dark]) {
      for (const background of ["--color-paper", "--color-paper-dim", "--color-surface"]) {
        expect(contrast(theme, "--color-ink", background)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(theme, "--color-ink-soft", background)).toBeGreaterThanOrEqual(AA_TEXT);
      }
    }
  });

  it("the primary button's label is readable on its face", () => {
    for (const theme of [light, dark]) {
      expect(contrast(theme, "--color-on-action", "--color-action")).toBeGreaterThanOrEqual(AA_TEXT);
      expect(value(theme, "--color-action-edge")).not.toBe(value(theme, "--color-action"));
    }
    // the plain GitHub teal is not dark enough for white text, which is why the face is deeper
    expect(contrast(light, "--color-on-action", "--color-github")).toBeLessThan(AA_TEXT);
  });

  it("text on the navy band is readable, and so are the source colours used there", () => {
    for (const theme of [light, dark]) {
      expect(contrast(theme, "--color-on-navy", "--color-navy")).toBeGreaterThanOrEqual(AA_TEXT);
    }
    for (const source of SOURCES) {
      expect(contrast(dark, `--color-${source}`, "--color-navy")).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it("the focus ring stands out from every background it can sit on", () => {
    for (const theme of [light, dark]) {
      for (const background of ["--color-paper", "--color-surface", "--color-navy"]) {
        expect(contrast(theme, "--color-focus", background)).toBeGreaterThanOrEqual(AA_UI);
      }
    }
  });

  it("marks in a source colour are visible on the page, except amber, which is documented", () => {
    for (const source of ["resume", "github", "linkedin", "gap"]) {
      expect(contrast(light, `--color-${source}`, "--color-paper"), source).toBeGreaterThanOrEqual(AA_UI);
    }
    // Amber on a light background is below 3:1. The rule in index.css: outline or label it.
    expect(contrast(light, "--color-certificate", "--color-paper")).toBeLessThan(AA_UI);
    expect(contrast(light, "--color-certificate-text", "--color-paper")).toBeGreaterThanOrEqual(AA_UI);
    expect(css).toMatch(/Amber is too light to stand alone/);
    for (const source of SOURCES) {
      expect(contrast(dark, `--color-${source}`, "--color-paper"), source).toBeGreaterThanOrEqual(AA_UI);
    }
  });
});

describe("older colour names still work", () => {
  it.each([
    ["--color-helix-teal", "--color-github"], ["--color-helix-teal-soft", "--color-github-soft"],
    ["--color-helix-violet", "--color-resume"], ["--color-helix-violet-soft", "--color-resume-soft"],
    ["--color-signal-coral", "--color-gap"], ["--color-signal-coral-soft", "--color-gap-soft"],
  ])("%s follows %s in both themes", (old, current) => {
    expect(themeBlock[old]).toBe(`var(${current})`);
    expect(darkBlock[old], "the dark theme must not pin the old name to a value").toBeUndefined();
    for (const theme of [light, dark]) expect(value(theme, old)).toBe(value(theme, current));
  });

  it("keeps the exact colours the app had before the tokens were renamed", () => {
    const before = {
      light: { "--color-helix-teal": "#0F9E8E", "--color-helix-teal-soft": "#CFEDE8", "--color-helix-violet": "#6C5CE0",
               "--color-helix-violet-soft": "#E3E0FA", "--color-signal-coral": "#E85D4C", "--color-signal-coral-soft": "#FBE2DE" },
      dark: { "--color-helix-teal": "#3CCFB4", "--color-helix-teal-soft": "#15393A", "--color-helix-violet": "#9C8EFF",
              "--color-helix-violet-soft": "#272552", "--color-signal-coral": "#FF8270", "--color-signal-coral-soft": "#3B2120" },
    };
    for (const [name, expected] of Object.entries(before.light)) expect(value(light, name), name).toBe(expected);
    for (const [name, expected] of Object.entries(before.dark)) expect(value(dark, name), name).toBe(expected);
  });
});

describe("radii, shadows, layers and motion", () => {
  it("has the four radii, named by use so Tailwind's own sizes are untouched", () => {
    expect(light["--radius-control"]).toBe("16px");
    expect(light["--radius-card"]).toBe("24px");
    expect(light["--radius-block"]).toBe("32px");
    expect(light["--radius-pill"]).toBe("999px");
    for (const builtIn of ["--radius-md", "--radius-lg", "--radius-xl", "--ease-out", "--ease-in-out"]) {
      expect(themeBlock[builtIn], `${builtIn} must not be overridden`).toBeUndefined();
    }
  });

  it("has three shadows, replaced by borders in the dark theme", () => {
    for (const name of ["--shadow-1", "--shadow-2", "--shadow-3"]) {
      expect(light[name]).toBeDefined();
      expect(darkBlock[name]).toBeDefined();
    }
    expect(darkBlock["--shadow-1"]).toContain("var(--color-line)");
  });

  it("orders the layers: content, sticky header, helper button, drawer, modal, toast, tooltip", () => {
    const order = ["--z-base", "--z-raised", "--z-sticky", "--z-fab", "--z-drawer", "--z-modal", "--z-toast", "--z-tooltip"]
      .map((name) => Number(light[name]));
    expect(order.every((n) => Number.isInteger(n))).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
  });

  it("has five durations from a button press to a count-up, and three easings", () => {
    const ms = ["--dur-press", "--dur-fast", "--dur-base", "--dur-slow", "--dur-story"].map((name) => parseInt(light[name], 10));
    expect(ms).toEqual([80, 140, 240, 420, 800]);
    for (const name of ["--ease-arrive", "--ease-move", "--ease-press"]) {
      expect(light[name]).toMatch(/^cubic-bezier\(/);
    }
  });
});
