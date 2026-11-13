import { open, reporter, sleep, text, waitText, clickButton, signUp, go, APP, SHOTS, FIXTURES, ACCOUNT_NAME } from "./lib.mjs";
const r = reporter("t7_mobile_speech");

// Part A: a phone cannot start the proctored test.
{
  const { browser, page, problems } = await open();
  await page.setUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125 Mobile Safari/537.36");
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await signUp(page, ACCOUNT_NAME);
  await go(page, "/app/mock", 1600);
  await clickButton(page, "Continue to camera check").catch(() => {});
  for (const box of await page.$$("input[type='checkbox']")) await box.click();
  await clickButton(page, "Continue to camera check");
  await r.step("a phone is refused at the start of the mock test", async () => {
    await waitText(page, "Take the mock test on a laptop or desktop", 10000);
    await page.screenshot({ path: `${SHOTS}/mobile-refused.png` });
  }, page);
  r.summary(problems);
  await browser.close();
}

// Part B: talking is heard through the microphone during the exam.
{
  const { browser, page, problems } = await open({ extraArgs: [`--use-file-for-fake-audio-capture=${FIXTURES.speech}`] });
  await signUp(page, ACCOUNT_NAME);
  await go(page, "/app/mock", 1600);
  for (const box of await page.$$("input[type='checkbox']")) await box.click();
  await clickButton(page, "Continue to camera check");
  await waitText(page, "Camera check");
  await clickButton(page, "Start in fullscreen");
  await r.step("the exam starts with the microphone in use", async () => {
    await page.waitForFunction(() => /question 1 of/i.test(document.body.innerText) || /fullscreen is required/i.test(document.body.innerText), { timeout: 12000 });
  }, page);
  await r.step("talking through the microphone is recorded as a signal", async () => {
    await waitText(page, "Talking or reading aloud", 20000);
    await page.screenshot({ path: `${SHOTS}/speech-recorded.png` });
  }, page);
  await r.step("talking is not a warning: any end comes from the integrity rule, shown as an automatic submission", async () => {
    await sleep(2000);
    const t = await text(page);
    if (/Warning \d of 2/.test(t)) throw new Error("talking was counted as a violation");
    if (/Session ended/.test(t) && !/Submitted automatically/.test(t)) throw new Error("the test ended without saying why");
  }, page);
  const ok = r.summary(problems);
  await browser.close();
  process.exit(ok ? 0 : 1);
}
