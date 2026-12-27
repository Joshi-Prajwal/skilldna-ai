import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { open, reporter, sleep, text, waitText, clickButton, signUp, go, fileInputs, APP, SHOTS, FIXTURES, ACCOUNT_NAME } from "./lib.mjs";
const r = reporter("t1_auth_dashboard");
const { browser, page, problems } = await open();
const pick = (s) => page.evaluate((x) => x, s);
const NOTES_FILE = path.join(os.tmpdir(), "skilldna-notes.txt");
fs.writeFileSync(NOTES_FILE, "not a certificate");

await r.step("landing loads with its headline", async () => {
  await page.goto(`${APP}/#/`, { waitUntil: "networkidle0", timeout: 60000 });
  await waitText(page, "verified");
  await page.screenshot({ path: `${SHOTS}/landing.png` });
}, page);

await r.step("'See how it works' scrolls and keeps the route", async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "See how it works").click());
  await sleep(1500);
  const hash = await page.evaluate(() => location.hash);
  if (hash !== "#/") throw new Error("route changed to " + hash);
}, page);

await r.step("login: wrong Gmail shows a clear message", async () => {
  await go(page, "/login", 800);
  await clickButton(page, "Create an account");
  await page.type('input[type="email"]', "a.b@yahoo.com");
  await waitText(page, "Only Gmail addresses");
}, page);

await r.step("login: weak password lists the rules still missing", async () => {
  await page.evaluate(() => { const i = document.querySelector('input[type="email"]'); i.value = ""; });
  await page.click('input[type="email"]', { clickCount: 3 });
  await page.type('input[type="email"]', "live.person@gmail.com");
  const pw = await page.$$('input[type="password"]');
  await pw[0].type("abc");
  await waitText(page, "At least 8 characters");
  const disabled = await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.includes("Create my profile")).disabled);
  if (!disabled) throw new Error("submit enabled for a weak password");
}, page);

await r.step("sign up with valid details lands on the dashboard", async () => {
  await page.evaluate(() => location.reload());
  await sleep(600);
  await page.goto(`${APP}/#/login`, { waitUntil: "networkidle0" });
  await sleep(600);
  await signUp(page, ACCOUNT_NAME);
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/dashboard-new.png` });
}, page);

await r.step("dashboard shows the practice cards and the honest note", async () => {
  await waitText(page, "Be honest with yourself");
  for (const label of ["Open improve plan", "Open daily challenge", "Open practice"]) await waitText(page, label);
}, page);

await r.step("a matching resume is counted", async () => {
  const inputs = await fileInputs(page);
  await inputs[0].uploadFile(FIXTURES.myResume);
  // wait for this upload's own result: words like "counted" are already on the page
  await page.waitForFunction(() => /Found \d+ skill/.test(document.querySelector("article[aria-label^='Resume']")?.innerText || ""), { timeout: 20000 });
}, page);

await r.step("the same resume again is not counted twice", async () => {
  const inputs = await fileInputs(page);
  await inputs[0].uploadFile(FIXTURES.myResume);
  await waitText(page, "not counted again");
}, page);

await r.step("a resume with another person's name is marked and excluded", async () => {
  const inputs = await fileInputs(page);
  await inputs[0].uploadFile(FIXTURES.otherResume);
  await waitText(page, "Different name");
}, page);

await r.step("certificates: 3 valid files are each scanned, one bad type gets its own error", async () => {
  const cert = (await page.$$('input[type="file"][multiple]'))[0];
  await cert.uploadFile(FIXTURES.myCertificate, FIXTURES.otherCertificate, NOTES_FILE);
  await waitText(page, "Results per file", 25000).catch(() => {});
  await sleep(3000);
  const rows = await page.evaluate(() => [...document.querySelectorAll("ul[aria-label='Results per file'] li")].map((li) => li.innerText.replace(/\s+/g, " ")));
  if (rows.length !== 3) throw new Error(`expected 3 result rows, got ${rows.length}: ${rows.join(" | ")}`);
  const txt = rows.join(" | ");
  if (!/Found \d+ skill/.test(txt)) throw new Error("the valid certificate found no skills: " + txt);
  if (!/not counted/.test(txt)) throw new Error("the other person's certificate was not excluded: " + txt);
  if (!/Unsupported|file type|Allowed/i.test(txt)) throw new Error("the unsupported file has no reason: " + txt);
  await page.evaluate(() => document.querySelector("ul[aria-label='Results per file']").scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${SHOTS}/certificates.png` });
}, page);

await r.step("identity panel lists every document with its status", async () => {
  await waitText(page, "Identity check");
  await waitText(page, "Counted");
  await waitText(page, "Already counted");
}, page);

await r.step("GitHub analysis fails with a readable message when offline or unknown", async () => {
  const input = await page.$('input[placeholder*="username"]');
  await input.type("this-user-does-not-exist-zz9");
  await clickButton(page, "Analyze");
  await sleep(4000);
  const t = await text(page);
  if (/Cannot read|undefined|TypeError|\[object/i.test(t)) throw new Error("raw error shown to user");
}, page);

await r.step("the score panel and breakdown render", async () => {
  await waitText(page, "Overall SkillDNA score");
  await waitText(page, "How was this score calculated?");
}, page);

await r.step("an unknown route returns to the landing page", async () => {
  await go(page, "/nope-nope", 1200);
  const hash = await page.evaluate(() => location.hash);
  if (hash !== "#/") throw new Error("unknown route stayed at " + hash);
}, page);

const ok = r.summary(problems);
await browser.close();
process.exit(ok ? 0 : 1);
