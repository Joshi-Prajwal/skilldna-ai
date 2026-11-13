// Browser checks for the GSAP motion: background, pinned scroll sequence, reduced motion and mobile.
// Run with the built frontend (see README). Every check reads real computed styles and transforms.
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const APP = process.env.APP_URL || "http://127.0.0.1:4173";
const route = (p) => `${APP}/#${p}`;
const ARTIFACTS = path.join(path.dirname(new URL(import.meta.url).pathname), "artifacts");
fs.mkdirSync(ARTIFACTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  return (await import("@sparticuz/chromium")).default.executablePath();
}
async function chromeArgs() {
  if (process.env.CHROME_PATH) return ["--no-sandbox"];
  return [...(await import("@sparticuz/chromium")).default.args];
}

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const browser = await puppeteer.launch({
  executablePath: await chromePath(),
  args: await chromeArgs(),
  headless: true,
  defaultViewport: { width: 1280, height: 860 },
});
const errors = [];
const newPage = async () => {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/ERR_NAME_NOT_RESOLVED/.test(m.text())) errors.push(m.text());
  });
  return page;
};

try {
  // ---------- desktop: landing ----------
  let page = await newPage();
  await page.goto(route("/"), { waitUntil: "networkidle0" });
  await sleep(2600);

  const helixD = () => page.evaluate(() => document.querySelector("svg path")?.getAttribute("d") || "");
  const d1 = await helixD();
  await sleep(700);
  const d2 = await helixD();
  check("helix backdrop rotates on its own (ticker)", d1 && d1 !== d2);

  const aurora = () => page.evaluate(() => getComputedStyle(document.querySelector("[data-aurora]")).transform);
  const a1 = await aurora();
  await sleep(1200);
  const a2 = await aurora();
  check("aurora fields drift over time", a1 !== a2);

  const progress = () => page.evaluate(() => {
    const bar = document.querySelector("[data-scroll-progress]");
    return bar ? parseFloat(new DOMMatrix(getComputedStyle(bar).transform).a) : -1;
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(400);
  const p0 = await progress();
  await page.evaluate(() => window.scrollTo(0, 1500));
  await sleep(900);
  const p1 = await progress();
  check("scroll progress bar fills as you scroll", p1 > p0 + 0.2, `${p0.toFixed(2)} -> ${p1.toFixed(2)}`);

  // "How it works" sticks while the section scrolls past: the steps block holds its 96 px offset.
  const stickyTop = () => page.evaluate(() => Math.round(document.querySelector("[data-steps-stick]").getBoundingClientRect().top));
  await page.evaluate(() => window.scrollTo(0, 900));
  await sleep(700);
  const stickyA = await stickyTop();
  await page.evaluate(() => window.scrollTo(0, 1250));
  await sleep(700);
  const stickyB = await stickyTop();
  check("how-it-works steps stay in view while the section scrolls", Math.abs(stickyA - 96) <= 3 && Math.abs(stickyB - 96) <= 3,
    `top ${stickyA}px then ${stickyB}px`);

  // Step cards light up in order as the pin progresses.
  const cardOpacity = (i) => page.evaluate((k) => parseFloat(getComputedStyle(document.querySelectorAll("[data-step-card]")[k]).opacity), i);
  await page.evaluate(() => window.scrollTo(0, 820));
  await sleep(600);
  const first = await cardOpacity(0);
  const lastEarly = await cardOpacity(3);
  await page.evaluate(() => window.scrollTo(0, 1600));
  await sleep(900);
  const lastLate = await cardOpacity(3);
  check("step cards light up in order as you scroll the section", first > lastEarly && lastLate > 0.95,
    `card1 ${first.toFixed(2)}, card4 early ${lastEarly.toFixed(2)} late ${lastLate.toFixed(2)}`);

  // The sequence line stays inside its grid (it used to run into the next section).
  const lineInside = await page.evaluate(() => {
    const svg = document.querySelector("[data-steps-section] svg");
    const grid = document.querySelector("[data-steps-section] .grid");
    return svg.getBoundingClientRect().bottom <= grid.getBoundingClientRect().bottom + 2;
  });
  check("sequence line stays inside the steps grid", lineInside);

  // Explainer text lights up word by word.
  // Put the paragraph in the middle of the screen, then let the scrub catch up.
  await page.evaluate(() => {
    const top = document.querySelector("[data-word]").parentElement.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - window.innerHeight * 0.45);
  });
  await sleep(1200);
  const words = await page.evaluate(() => {
    const all = [...document.querySelectorAll("[data-word]")];
    const op = (el) => parseFloat(getComputedStyle(el).opacity);
    return { first: op(all[0]), last: op(all[all.length - 1]) };
  });
  check("explainer words light up as you scroll", words.first > words.last, `first ${words.first.toFixed(2)}, last ${words.last.toFixed(2)}`);

  // "See how it works" must scroll to the section, not change the route (the page used to go blank).
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "See how it works").click());
  await sleep(1600);
  const afterClick = await page.evaluate(() => ({
    hash: location.hash,
    text: document.body.innerText.length,
    sectionAtTop: Math.abs(document.getElementById("how-it-works").getBoundingClientRect().top) < 120,
  }));
  check("See how it works scrolls to the steps and keeps the page", afterClick.hash === "#/" && afterClick.text > 500 && afterClick.sectionAtTop,
    `hash ${afterClick.hash}, ${afterClick.text} chars`);

  await page.screenshot({ path: path.join(ARTIFACTS, "landing-desktop.png") });
  await page.close();

  // ---------- unknown routes fall back to the landing page ----------
  page = await newPage();
  await page.goto(route("/no-such-page"), { waitUntil: "networkidle0" });
  await sleep(800);
  const fallback = await page.evaluate(() => ({ hash: location.hash, text: document.body.innerText.length }));
  check("unknown route shows the landing page, not a blank screen", fallback.hash === "#/" && fallback.text > 500, `hash ${fallback.hash}`);
  await page.close();

  // ---------- desktop: login aurora ----------
  page = await newPage();
  await page.goto(route("/login"), { waitUntil: "networkidle0" });
  await sleep(800);
  check("login page has the aurora", await page.evaluate(() => !!document.querySelector("[data-aurora]")));
  await page.close();

  // ---------- reduced motion ----------
  page = await newPage();
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(route("/"), { waitUntil: "networkidle0" });
  await sleep(300);
  const reduced = await page.evaluate(() => ({
    pinned: !!document.querySelector(".pin-spacer"),
    cardOpacity: parseFloat(getComputedStyle(document.querySelector("[data-step-card]")).opacity),
    heroVisible: parseFloat(getComputedStyle(document.querySelector("[data-hero-line]")).opacity),
    helixD: document.querySelector("svg path")?.getAttribute("d") || "",
  }));
  await sleep(700);
  const reducedHelixD = await page.evaluate(() => document.querySelector("svg path")?.getAttribute("d") || "");
  check("reduced motion: no pinning, content fully visible", !reduced.pinned && reduced.cardOpacity === 1 && reduced.heroVisible === 1,
    `pinned=${reduced.pinned} card=${reduced.cardOpacity} hero=${reduced.heroVisible}`);
  check("reduced motion: backdrop is still, not spinning", reduced.helixD === reducedHelixD && reduced.helixD.length > 0);
  await page.close();

  // ---------- mobile ----------
  page = await newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(route("/"), { waitUntil: "networkidle0" });
  await sleep(2400);
  const mobile = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    helixHidden: getComputedStyle(document.querySelector("[aria-hidden='true'] svg").parentElement).display === "none",
  }));
  check("phone layout: no horizontal scroll", mobile.overflow <= 1, `overflow ${mobile.overflow}px`);
  check("phone layout: helix backdrop hidden", mobile.helixHidden);
  await page.screenshot({ path: path.join(ARTIFACTS, "landing-mobile.png"), fullPage: false });
  await page.close();
} catch (err) {
  check("motion checks ran to completion", false, err.message.split("\n")[0]);
} finally {
  check("no page errors during the motion checks", errors.length === 0, errors.length ? errors[0] : "");
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} motion checks passed`);
  process.exit(failed ? 1 : 0);
}
