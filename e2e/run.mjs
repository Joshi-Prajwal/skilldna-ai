import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const APP = process.env.APP_URL || "http://127.0.0.1:4173";
// The app uses HashRouter (for GitHub Pages), so every route lives after "#".
const route = (p) => `${APP}/#${p}`;
const ARTIFACTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "artifacts");
fs.mkdirSync(ARTIFACTS, { recursive: true });

async function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const chromium = (await import("@sparticuz/chromium")).default;
  return chromium.executablePath();
}

async function chromeArgs() {
  const base = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--no-sandbox"];
  if (process.env.CHROME_PATH) return base;
  const chromium = (await import("@sparticuz/chromium")).default;
  return [...chromium.args, ...base];
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
async function step(name, fn, page) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log(`PASS  ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.log(`FAIL  ${name}\n      ${err.message.split("\n")[0]}`);
    if (page) await page.screenshot({ path: path.join(ARTIFACTS, `${name.replace(/\W+/g, "-")}.png`) }).catch(() => {});
    throw err; // later steps depend on earlier ones
  }
}

async function textOf(page, selector) {
  return page.$eval(selector, (el) => el.textContent);
}

async function waitForText(page, text, timeout = 15000) {
  // innerText reflects CSS text-transform (uppercase labels), so compare case-insensitively.
  await page.waitForFunction(
    (t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()),
    { timeout },
    text
  );
}

async function clickButton(page, label, timeout = 15000) {
  // Pages load lazily, so wait for the control to appear before clicking it.
  await page.waitForFunction(
    (l) => [...document.querySelectorAll("button, a")].some((b) => b.innerText.trim().startsWith(l)),
    { timeout },
    label
  ).catch(() => {
    throw new Error(`No button or link starting with "${label}"`);
  });
  await page.evaluate((l) => {
    const btn = [...document.querySelectorAll("button, a")].find((b) => b.innerText.trim().startsWith(l));
    btn.click();
  }, label);
}

const browser = await puppeteer.launch({
  executablePath: await chromePath(),
  args: await chromeArgs(),
  headless: true,
  defaultViewport: { width: 1280, height: 900 },
});

const email = `e2etester${Date.now()}@gmail.com`;
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("      page error:", e.message));

try {
  await step("landing page loads", async () => {
    await page.goto(route("/"), { waitUntil: "networkidle0" });
    const title = await page.title();
    if (!/SkillDNA/i.test(title)) throw new Error(`unexpected title: ${title}`);
  }, page);

  await step("register a new account and reach the dashboard", async () => {
    await page.goto(route("/login"), { waitUntil: "networkidle0" });
    await clickButton(page, "Create an account");
    await page.type('input[type="text"], input:not([type])', "Erin Tester");
    await page.type('input[type="email"]', email);
    const passwords = await page.$$('input[type="password"]');
    await passwords[0].type("TestPass123!");
    await passwords[1].type("TestPass123!"); // confirm password
    await clickButton(page, "Create my profile");
    await page.waitForFunction(() => location.hash === "#/app/onboarding", { timeout: 15000 });
    await clickButton(page, "Skip for now");
    await page.waitForFunction((path) => location.hash === `#${path}`, { timeout: 15000 }, "/app");
    await waitForText(page, "Welcome back");
  }, page);

  await step("dashboard shows practice cards for plan, daily challenge and mock exam", async () => {
    for (const href of ["#/app/plan", "#/app/daily", "#/app/mock"]) {
      const found = await page.evaluate((h) => [...document.querySelectorAll("a")].some((a) => a.getAttribute("href") === h), href);
      if (!found) throw new Error(`missing card link: ${href}`);
    }
  }, page);

  await step("improve plan lists detailed gaps and ticking a task saves", async () => {
    await clickButton(page, "Open improve plan");
    await page.waitForFunction((path) => location.hash === `#${path}`, { timeout: 10000 }, "/app/plan");
    await waitForText(page, "Your skill-gap roadmap");
    await waitForText(page, "Phase 1");
    const cards = await page.$$("article button");
    if (cards.length === 0) throw new Error("no skill cards on the plan");
    await cards[0].click();
    await waitForText(page, "Weekly tasks");
    const box = await page.$("article input[type='checkbox']");
    if (!box) throw new Error("no task checkbox");
    await box.click();
    await sleep(800); // the server confirms the tick before the card refreshes
    const ticked = await page.$eval("article input[type='checkbox']", (el) => el.checked);
    if (!ticked) throw new Error("task checkbox did not stay ticked");
    const resourceLinks = await page.$$eval("article a[target='_blank']", (els) => els.map((e) => e.rel));
    if (resourceLinks.length === 0 || !resourceLinks.every((r) => r.includes("noopener"))) {
      throw new Error("resource links are missing target/rel safety attributes");
    }
  }, page);

  await step("daily challenge: answer once and see the explanation", async () => {
    await page.goto(route("/app/daily"), { waitUntil: "networkidle0" });
    await waitForText(page, "Submit answer");
    const hasTextBox = await page.$("textarea[aria-label='Your answer']");
    if (hasTextBox) {
      await page.type("textarea[aria-label='Your answer']", "a short answer");
    } else {
      const options = await page.$$("main button[type='button']:not([disabled])");
      if (options.length === 0) throw new Error("no answer options");
      await options[0].click();
    }
    await clickButton(page, "Submit answer");
    await page.waitForFunction(() => /Correct|Not this time/.test(document.body.innerText), { timeout: 10000 });
    const explanationVisible = await page.evaluate(() => /Come back tomorrow/.test(document.body.innerText));
    if (!explanationVisible) throw new Error("result panel not shown");
    const submitGone = await page.evaluate(() => ![...document.querySelectorAll("button")].some((b) => b.innerText.startsWith("Submit answer")));
    if (!submitGone) throw new Error("submit still offered after answering");
  }, page);

  await step("mock test: camera check, fullscreen start and a recorded violation", async () => {
    await page.goto(route("/app/mock"), { waitUntil: "networkidle0" });
    await waitForText(page, "Proctored practice");
    const boxes = await page.$$("input[type='checkbox']");
    for (const box of boxes) await box.click();
    await clickButton(page, "Continue to camera check");
    await waitForText(page, "Camera check");
    await page.waitForSelector("video", { timeout: 10000 });
    await clickButton(page, "Start in fullscreen");
    const started = await page.waitForFunction(
      () => /question 1 of/i.test(document.body.innerText) || /fullscreen is required/i.test(document.body.innerText),
      { timeout: 15000 }
    ).then(() => true).catch(() => false);
    const text = await page.evaluate(() => document.body.innerText);
    if (/fullscreen is required/i.test(text)) {
      // Headless Chrome may refuse fullscreen. Record it and keep checking the rest of the flow.
      console.log("      note: fullscreen refused by this headless browser; monitoring checked on a synthetic event only");
    } else if (!started) {
      throw new Error("exam did not start");
    }
    // A window blur is one violation. Dispatched directly, since a headless window cannot lose focus for real.
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await waitForText(page, "Warning 1 of 2", 10000);
  }, page);

  await step("mock test ends after the third violation and shows the result", async () => {
    // The page ignores a blur that follows another violation within 1.5 s, so wait between events.
    await sleep(1600);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await sleep(1600);
    await page.evaluate(() => document.dispatchEvent(new Event("copy", { cancelable: true })));
    await waitForText(page, "Session ended", 10000);
    await waitForText(page, "Violations");
  }, page);
} catch (err) {
  // already recorded by step()
} finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  fs.writeFileSync(path.join(ARTIFACTS, "results.json"), JSON.stringify(results, null, 2));
  console.log(`\n${results.length - failed} of ${results.length} browser checks passed`);
  process.exit(failed ? 1 : 0);
}
