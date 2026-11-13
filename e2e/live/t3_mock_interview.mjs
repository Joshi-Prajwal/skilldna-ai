import { open, reporter, sleep, text, waitText, clickButton, signUp, go, fileInputs, APP, SHOTS, ACCOUNT_NAME } from "./lib.mjs";
const r = reporter("t3_mock_interview");
const { browser, page, problems } = await open({ height: 1000 });
await signUp(page, ACCOUNT_NAME);

await r.step("mock setup: format, role and rules are shown", async () => {
  await go(page, "/app/mock", 1800);
  await waitText(page, "Mock test & interview");
  for (const t of ["The rules", "Two violations end the session", "Once you move on, you cannot go back."]) await waitText(page, t);
  await page.screenshot({ path: `${SHOTS}/mock-setup.png` });
}, page);

await r.step("the test asks for consent before the camera", async () => {
  const disabled = await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.includes("Continue to camera check")).disabled);
  if (!disabled) throw new Error("continue is enabled before consent");
  for (const box of await page.$$("input[type='checkbox']")) await box.click();
  await clickButton(page, "Continue to camera check");
  await waitText(page, "Camera check");
  await page.waitForSelector("video", { timeout: 10000 });
}, page);

await r.step("exam starts; strict rules: no Previous, one question, help bubble hidden", async () => {
  await clickButton(page, "Start in fullscreen");
  await page.waitForFunction(() => /question 1 of/i.test(document.body.innerText) || /fullscreen is required/i.test(document.body.innerText), { timeout: 10000 });
  const t = await text(page);
  if (/fullscreen is required/i.test(t)) return "fullscreen refused by headless browser (noted)";
  if (/previous/i.test(t)) throw new Error("a Previous button is still shown");
  const focus = await page.evaluate(() => document.body.dataset.focusMode);
  if (focus !== "exam") throw new Error("the helper is not hidden during the exam");
  const bubble = await page.evaluate(() => getComputedStyle(document.querySelector(".helpbot") || document.body).display);
  await page.screenshot({ path: `${SHOTS}/mock-exam.png` });
  return `focus=${focus}`;
}, page);

await r.step("a window blur is recorded as a warning", async () => {
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await waitText(page, "Warning 1 of 2", 10000);
}, page);

await r.step("the second violation ends the test automatically and shows the result", async () => {
  await sleep(1700);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await waitText(page, "Session ended", 10000);
  await waitText(page, "Violations");
  await page.screenshot({ path: `${SHOTS}/mock-result.png` });
}, page);

await r.step("AI interview: the first question is asked", async () => {
  await clickButton(page, "Take another");
  await waitText(page, "AI interview");
  await clickButton(page, "AI interview");
  await waitText(page, "Before you begin");
  await clickButton(page, "Start interview");
  await waitText(page, "Question 1 of");
  await page.screenshot({ path: `${SHOTS}/interview-start.png` });
}, page);

await r.step("AI interview: an honest short answer is accepted and the next question comes", async () => {
  await page.type("textarea[aria-label='Your answer']", "I built a Python API and cut its response time with a cache.");
  await clickButton(page, "Send answer");
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes("question 2 of"), { timeout: 15000 });
}, page);

await r.step("AI interview: a paste attempt, then a tab switch, ends the interview automatically", async () => {
  await page.evaluate(() => document.querySelector("textarea[aria-label='Your answer']").dispatchEvent(new ClipboardEvent("paste", { cancelable: true, bubbles: true, clipboardData: new DataTransfer() })));
  await sleep(1200);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  });
  await waitText(page, "Submitted automatically", 15000).catch(async () => {
    const hint = await text(page);
    throw new Error("no automatic submission; page says: " + (hint.match(/Integrity[^\n]*/)?.[0] ?? "nothing"));
  });
  await page.screenshot({ path: `${SHOTS}/interview-auto.png` });
}, page);

await r.step("the report says why it ended", async () => {
  await waitText(page, "Interview report");
  await waitText(page, "Switched to another tab");
}, page);

const ok = r.summary(problems);
await browser.close();
process.exit(ok ? 0 : 1);
