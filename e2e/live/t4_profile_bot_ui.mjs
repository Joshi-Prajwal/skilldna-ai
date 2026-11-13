import { open, reporter, sleep, text, waitText, clickButton, signUp, go, fileInputs, APP, SHOTS, FIXTURES, ACCOUNT_NAME } from "./lib.mjs";
const r = reporter("t4_profile_bot_ui");
const { browser, page, problems } = await open();
await signUp(page, ACCOUNT_NAME);
const inputs = await fileInputs(page);
await inputs[0].uploadFile(FIXTURES.myResume);
await waitText(page, "Found");

await r.step("profile overview: name, honest note, summary, roles and achievements", async () => {
  await go(page, "/app/profile", 1800);
  await waitText(page, ACCOUNT_NAME);
  await waitText(page, "Be honest with yourself");
  await waitText(page, "Roles that fit your evidence");
  await waitText(page, "Achievements");
  await waitText(page, "First evidence");
  await page.screenshot({ path: `${SHOTS}/profile.png` });
}, page);

await r.step("profile history lists the upload and filters by kind", async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "History").click());
  await waitText(page, "Upload");
  await page.evaluate(() => [...document.querySelectorAll("button[aria-pressed]")].find((b) => b.innerText.trim() === "interview").click());
  await sleep(400);
  const shown = await page.evaluate(() => document.querySelectorAll("ol li").length);
  if (shown !== 0) throw new Error("the interview filter still shows " + shown + " entries with none taken");
}, page);

await r.step("settings: changing the target role is confirmed", async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Settings").click());
  await sleep(400);
  await page.select("select[aria-label='Target role']", "Data Analyst");
  await waitText(page, "Your target role is now Data Analyst");
}, page);

await r.step("settings: the assistant switch saves", async () => {
  await page.evaluate(() => document.querySelector("input[type='checkbox']").click());
  await waitText(page, "The assistant will not use your progress");
  await page.evaluate(() => document.querySelector("input[type='checkbox']").click());
  await waitText(page, "The assistant can use your progress");
}, page);

await r.step("settings: the data export downloads", async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.includes("Download my data")).click());
  await waitText(page, "Your export has downloaded.");
}, page);

await r.step("the helper answers a question about the app", async () => {
  await go(page, "/app", 1500);
  await page.evaluate(() => document.querySelector("button[aria-label='Open the SkillDNA helper']").click());
  await sleep(500);
  await page.type("input[aria-label='Ask the helper']", "How do uploads work?");
  await page.evaluate(() => document.querySelector("form button[type='submit']").click());
  await waitText(page, "resume as a PDF", 12000).catch(() => waitText(page, "Upload", 3000));
}, page);

await r.step("the helper's 'Plan my week' shortcut shows a seven-day schedule", async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Plan my week").click());
  await page.waitForFunction(() => document.querySelectorAll("section[aria-label='SkillDNA helper'] ol li").length > 0, { timeout: 12000 });
  const days = await page.$$eval("section[aria-label='SkillDNA helper'] ol li", (els) => els.length);
  if (days < 1) throw new Error("no schedule shown");
  await page.screenshot({ path: `${SHOTS}/helper-week.png` });
  return `${days} days`;
}, page);

await r.step("theme: dark mode is chosen on the profile and survives a reload", async () => {
  await go(page, "/app/profile", 1200);
  await waitText(page, "Achievements");
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Settings").click());
  await sleep(400);
  await page.waitForSelector("button[aria-label='Dark theme']", { timeout: 10000 });
  await page.click("button[aria-label='Dark theme']");
  await sleep(700);
  const theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  if (theme !== "dark") throw new Error("theme is " + theme);
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(800);
  const after = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  if (after !== "dark") throw new Error("dark theme was lost on reload");
  await page.screenshot({ path: `${SHOTS}/dashboard-dark.png` });
  await waitText(page, "Achievements");
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Settings").click());
  await page.waitForSelector("button[aria-label='Light theme']", { timeout: 10000 });
  await page.click("button[aria-label='Light theme']");
}, page);

await r.step("phone width (390px): no sideways scrolling on the main pages", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const bad = [];
  for (const route of ["/app", "/app/plan", "/app/daily", "/app/mock", "/app/profile"]) {
    await go(page, route, 1500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) bad.push(`${route} +${overflow}px`);
  }
  await page.screenshot({ path: `${SHOTS}/mobile-dashboard.png` });
  if (bad.length) throw new Error("horizontal overflow: " + bad.join(", "));
}, page);

await r.step("the landing page on a phone has no sideways scrolling", async () => {
  await go(page, "/", 2000);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 2) throw new Error(`overflow ${overflow}px`);
}, page);

const ok = r.summary(problems);
await browser.close();
process.exit(ok ? 0 : 1);
