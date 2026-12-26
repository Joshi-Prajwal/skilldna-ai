// Browser checks for motion: the hero helix, in-page scrolling, reduced motion and the phone layout.
// Run with the built frontend (see README). Every check reads real computed styles and transforms.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const APP = process.env.APP_URL || "http://127.0.0.1:4173";
const route = (p) => `${APP}/#${p}`;
const ARTIFACTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "artifacts");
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

  const helixD = () => page.evaluate(() => document.querySelector("figure svg path")?.getAttribute("d") || "");
  const d1 = await helixD();
  await sleep(700);
  check("hero helix turns on its own", d1 && d1 !== (await helixD()));

  // "See how it works" must scroll to the section, not change the route (the page used to go blank).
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
  await sleep(600);
  const still = () => page.evaluate(() => document.querySelector("figure svg path")?.getAttribute("d") || "");
  const s1 = await still();
  await sleep(700);
  check("reduced motion: the helix does not turn", s1.length > 0 && s1 === (await still()));
  const counts = await page.evaluate(() => [...document.querySelectorAll("[data-count]")].map((el) => el.textContent === el.dataset.count));
  check("reduced motion: the numbers show their final values", counts.length === 4 && counts.every(Boolean));
  await page.close();

  // ---------- mobile ----------
  page = await newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(route("/"), { waitUntil: "networkidle0" });
  await sleep(1500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("phone layout: no horizontal scroll", overflow <= 1, `overflow ${overflow}px`);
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
