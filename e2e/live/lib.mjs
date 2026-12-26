import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/* Files the suites upload. The two "other person" files ship with the repo. YOUR resume and a certificate
   of yours are personal, so they are read from paths you set (see README.md). */
export const FIXTURES = {
  myResume: process.env.MY_RESUME_PDF || path.join(HERE, "fixtures", "my_resume.pdf"),
  myCertificate: process.env.MY_CERT_IMAGE || path.join(HERE, "fixtures", "my_certificate.png"),
  otherResume: path.join(HERE, "fixtures", "resume_other_person.pdf"),
  otherCertificate: path.join(HERE, "fixtures", "cert_other_person.png"),
  speech: path.join(HERE, "fixtures", "speech.wav"),
};
export const ACCOUNT_NAME = process.env.ACCOUNT_NAME || "Tarun R Example";

export const APP = process.env.APP || "http://localhost:5173";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SHOTS = path.join(HERE, "shots");
fs.mkdirSync(SHOTS, { recursive: true });

export async function open({ width = 1280, height = 900, reduceMotion = false, extraArgs = [] } = {}) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...extraArgs],
    headless: process.env.HEADLESS !== "false",
    slowMo: Number(process.env.SLOWMO || 0),
    defaultViewport: { width, height },
  });
  const page = await browser.newPage();
  if (reduceMotion) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const problems = { pageErrors: [], consoleErrors: [], badResponses: [] };
  page.on("pageerror", (e) => problems.pageErrors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/ERR_NAME_NOT_RESOLVED|fonts\.g|Failed to load resource: the server responded with a status of (401|404)/.test(m.text()) && !(problems.expectedStatus && m.text().includes(`status of ${problems.expectedStatus}`)))
      problems.consoleErrors.push(m.text().slice(0, 200));
  });
  page.on("response", (r) => {
    const url = r.url();
    if (/\/(auth|plan|daily|mock|interview|profile|report|resume|ocr|github|assistant|reminders)/.test(url) && r.status() >= 500)
      problems.badResponses.push(`${r.status()} ${url.replace(/^https?:\/\/[^/]+/, "")}`);
  });
  return { browser, page, problems };
}

export function reporter(name) {
  const results = [];
  return {
    results,
    async step(label, fn, page) {
      try {
        const detail = await fn();
        results.push({ label, ok: true, detail: detail ?? "" });
        console.log(`PASS  ${label}${detail ? "  (" + detail + ")" : ""}`);
      } catch (e) {
        results.push({ label, ok: false, detail: e.message.split("\n")[0] });
        console.log(`FAIL  ${label}  -> ${e.message.split("\n")[0]}`);
        if (page) await page.screenshot({ path: `${SHOTS}/${name}-${label.replace(/\W+/g, "-").slice(0, 40)}.png` }).catch(() => {});
      }
    },
    summary(problems) {
      const failed = results.filter((r) => !r.ok);
      console.log(`\n${results.length - failed.length}/${results.length} passed`);
      if (problems) {
        console.log("page errors:", problems.pageErrors.length ? problems.pageErrors.slice(0, 5) : "none");
        console.log("console errors:", problems.consoleErrors.length ? problems.consoleErrors.slice(0, 5) : "none");
        console.log("server 5xx:", problems.badResponses.length ? problems.badResponses.slice(0, 5) : "none");
      }
      fs.writeFileSync(path.join(HERE, `${name}.json`), JSON.stringify({ results, problems }, null, 2));
      return failed.length === 0;
    },
  };
}

export async function text(page) {
  return page.evaluate(() => document.body.innerText);
}

export async function waitText(page, t, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await text(page)).toLowerCase().includes(t.toLowerCase())) return true;
    await sleep(250);
  }
  throw new Error(`text not found: "${t}"`);
}

export async function clickButton(page, label, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const ok = await page.evaluate((l) => {
      const all = [...document.querySelectorAll("button, a")].filter((b) => !b.disabled);
      const el = all.find((b) => b.innerText.trim().startsWith(l)) || all.find((b) => b.innerText.includes(l));
      if (!el) return false;
      el.click();
      return true;
    }, label);
    if (ok) return;
    await sleep(250);
  }
  throw new Error(`no clickable "${label}"`);
}

export async function signUp(page, name = ACCOUNT_NAME) {
  await page.goto(`${APP}/#/login`, { waitUntil: "networkidle0", timeout: 60000 });
  await sleep(800);
  await clickButton(page, "Create an account");
  await sleep(400);
  await page.type('input[type="text"], input:not([type])', name);
  await page.type('input[type="email"]', `live${Date.now()}@gmail.com`);
  const pw = await page.$$('input[type="password"]');
  await pw[0].type("TestPass123!");
  await pw[1].type("TestPass123!");
  await clickButton(page, "Create my profile");
  await page.waitForFunction(() => location.hash === "#/app/onboarding", { timeout: 20000 });
  await clickButton(page, "Skip for now");
  await page.waitForFunction(() => location.hash === "#/app", { timeout: 20000 });
  await waitText(page, "Welcome back");
}

export async function go(page, route, settle = 1500) {
  await page.goto(`${APP}/#${route}`, { waitUntil: "networkidle0", timeout: 60000 });
  await sleep(settle);
}

export async function fileInputs(page) {
  return page.$$('input[type="file"]');
}
