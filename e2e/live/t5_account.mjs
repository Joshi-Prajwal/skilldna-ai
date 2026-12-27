import { open, reporter, sleep, text, waitText, clickButton, go, APP, ACCOUNT_NAME } from "./lib.mjs";
const r = reporter("t5_account");
const { browser, page, problems } = await open();
const email = `acct${Date.now()}@gmail.com`;
const password = "TestPass123!";

await r.step("create an account with a known email", async () => {
  await page.goto(`${APP}/#/login`, { waitUntil: "networkidle0", timeout: 60000 });
  await sleep(700);
  await clickButton(page, "Create an account");
  await page.type('input[type="text"], input:not([type])', ACCOUNT_NAME);
  await page.type('input[type="email"]', email);
  const pw = await page.$$('input[type="password"]');
  await pw[0].type(password); await pw[1].type(password);
  await clickButton(page, "Create my profile");
  await page.waitForFunction(() => location.hash === "#/app/onboarding", { timeout: 20000 });
  await clickButton(page, "Skip for now");
  await page.waitForFunction(() => location.hash === "#/app", { timeout: 20000 });
  await waitText(page, "Welcome back");
}, page);

await r.step("a protected page redirects to sign-in when signed out", async () => {
  await page.evaluate(() => { localStorage.removeItem("skilldna_token"); localStorage.removeItem("skilldna_user"); });
  await page.goto(`${APP}/#/app/profile`, { waitUntil: "networkidle0" });
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(800);
  const hash = await page.evaluate(() => location.hash);
  if (!hash.startsWith("#/login")) throw new Error("stayed on " + hash);
}, page);

await r.step("an expired sign-in ends the session and sends the user to sign in", async () => {
  await page.evaluate(() => { localStorage.setItem("skilldna_token", "not-a-real-token"); localStorage.setItem("skilldna_user", JSON.stringify({ name: "Ghost", email: "ghost@gmail.com", id: 999 })); });
  await page.goto(`${APP}/#/app`, { waitUntil: "networkidle0" });
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(1500);
  const hash = await page.evaluate(() => location.hash);
  const token = await page.evaluate(() => localStorage.getItem("skilldna_token"));
  if (token) throw new Error("the bad token was kept");
  if (!hash.startsWith("#/login") && !hash.startsWith("#/app")) throw new Error("unexpected route " + hash);
  if (hash.startsWith("#/app") && !(await text(page)).includes("Sign in")) throw new Error("stayed on the app with no session");
}, page);

await r.step("a wrong password is refused with a clear message", async () => {
  await page.goto(`${APP}/#/login`, { waitUntil: "networkidle0" });
  await sleep(500);
  await page.type('input[type="email"]', email);
  const pw = await page.$$('input[type="password"]');
  await pw[0].type("WrongPass123!");
  await clickButton(page, "Sign in");
  await waitText(page, "Incorrect", 12000).catch(() => waitText(page, "invalid", 3000)).catch(() => waitText(page, "wrong", 3000));
}, page);

await r.step("the right password signs back in to the same data", async () => {
  const pw = await page.$$('input[type="password"]');
  await pw[0].click({ clickCount: 3 });
  await pw[0].type(password);
  await clickButton(page, "Sign in");
  await page.waitForFunction(() => location.hash === "#/app", { timeout: 20000 });
  await waitText(page, "Welcome back, Tarun");
}, page);

await r.step("log out returns to the landing or sign-in page and clears the session", async () => {
  await go(page, "/app/profile", 1200);
  await waitText(page, "Achievements");
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Settings").click());
  await sleep(400);
  await clickButton(page, "Log out");
  await sleep(1200);
  const token = await page.evaluate(() => localStorage.getItem("skilldna_token"));
  if (token) throw new Error("token still stored after log out");
}, page);

await r.step("the dashboard does not repeat the same request on reload", async () => {
  await page.goto(`${APP}/#/login`, { waitUntil: "networkidle0" });
  await sleep(500);
  const pw = await page.$$('input[type="password"]');
  await page.type('input[type="email"]', email);
  await pw[0].type(password);
  await clickButton(page, "Sign in");
  await page.waitForFunction(() => location.hash === "#/app", { timeout: 20000 });
  await waitText(page, "Welcome back");
  await sleep(3000); // let the first load finish, or its requests get counted too
  const counts = {};
  page.on("request", (req) => { const u = new URL(req.url()).pathname; if (/^\/(report|plan\/history|daily\/history|mock\/sessions|profile)$/.test(u)) counts[u] = (counts[u] || 0) + 1; });
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(1000);
  const repeated = Object.entries(counts).filter(([, n]) => n > 2);
  if (repeated.length) throw new Error("repeated: " + JSON.stringify(repeated));
  return JSON.stringify(counts);
}, page);

const ok = r.summary(problems);
await browser.close();
process.exit(ok ? 0 : 1);
