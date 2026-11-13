import { open, reporter, sleep, text, waitText, clickButton, signUp, go, fileInputs, APP, SHOTS, FIXTURES, ACCOUNT_NAME } from "./lib.mjs";
const r = reporter("t2_plan_learn_daily");
const { browser, page, problems } = await open();
// The locked-phase check below is meant to be refused by the server (423). That log line is expected.
problems.expectedStatus = 423;

await signUp(page, ACCOUNT_NAME);
await r.step("set up evidence: upload the resume so the plan has real gaps", async () => {
  const inputs = await fileInputs(page);
  await inputs[0].uploadFile(FIXTURES.myResume);
  await waitText(page, "Found");
}, page);

await r.step("improve plan opens with the ranked skills-to-improve list", async () => {
  await go(page, "/app/plan", 2200);
  await waitText(page, "Skills to improve");
  const items = await page.$$eval("section[aria-label='Skills to improve'] li", (els) => els.length);
  if (items === 0) throw new Error("the ranked list is empty");
  await page.screenshot({ path: `${SHOTS}/plan-top.png` });
  return `${items} ranked`;
}, page);

await r.step("'Open this skill' jumps to the card and opens it", async () => {
  await page.evaluate(() => [...document.querySelectorAll("section[aria-label='Skills to improve'] button")].find((b) => b.innerText.includes("Open this skill")).click());
  await sleep(1200);
  const state = await page.evaluate(() => {
    const target = [...document.querySelectorAll("section[aria-label='Skills to improve'] li")].find((li) => li.innerText.includes("Open this skill"));
    const opened = [...document.querySelectorAll("article[id^='skill-']")].filter((a) => a.innerText.toLowerCase().includes("study notes")).map((a) => a.id);
    return { opened, scrolled: window.scrollY };
  });
  if (state.opened.length === 0) throw new Error("no skill card is open after the click");
}, page);

await r.step("ticking the first task saves it on the server and survives a reload", async () => {
  const box = await page.$("article input[type='checkbox']");
  await box.click();
  await sleep(1200);
  const checked = await page.$eval("article input[type='checkbox']", (el) => el.checked);
  if (!checked) throw new Error("the tick did not stay");
  const saved = await page.evaluate(async () => {
    const token = localStorage.getItem("skilldna_token");
    const plan = await (await fetch("/plan?role=Full-Stack%20Developer", { headers: { Authorization: `Bearer ${token}` } })).json();
    return plan.items.flatMap((i) => i.tasks).filter((t) => t.done).length;
  });
  if (saved < 1) throw new Error("the server has no record of the tick");
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(1500);
  // cards start closed after a reload: open the first one, then the tick should still be there
  await page.evaluate(() => document.querySelector("article button")?.click());
  await sleep(900);
  const again = await page.evaluate(() => document.querySelector("article input[type='checkbox']")?.checked);
  if (!again) throw new Error("the tick was lost after reload");
  return `${saved} saved`;
}, page);

await r.step("later phases are locked with the reason", async () => {
  await waitText(page, "This phase is locked");
  const reason = await page.evaluate(() => document.body.innerText.match(/Finish Phase \d and pass its test to unlock this phase\./)?.[0]);
  if (!reason) throw new Error("no unlock reason shown");
  return reason;
}, page);

await r.step("the server refuses a task in a locked phase (not just hidden in the UI)", async () => {
  const status = await page.evaluate(async () => {
    const token = localStorage.getItem("skilldna_token");
    const plan = await (await fetch("/plan?role=Full-Stack%20Developer", { headers: { Authorization: `Bearer ${token}` } })).json();
    const locked = plan.items.find((it) => it.locked);
    if (!locked) return "no locked item";
    const res = await fetch(`/plan/tasks/${locked.tasks[0].key}?role=Full-Stack%20Developer`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ done: true }),
    });
    return res.status;
  });
  if (status !== 423) throw new Error("expected 423 Locked, got " + status);
}, page);

await r.step("learn card: build a full roadmap from scratch in its own mode", async () => {
  await page.select("#learn-role", "Data Analyst");
  await clickButton(page, "Build full roadmap");
  await waitText(page, "Learning from scratch: Data Analyst");
  const skillsCardGone = await page.evaluate(() => !document.querySelector("section[aria-label='Skills to improve']"));
  if (!skillsCardGone) throw new Error("the gap list still shows in scratch mode");
  await page.screenshot({ path: `${SHOTS}/plan-scratch.png` });
}, page);

await r.step("scratch mode has every skill for the role, even ones the resume shows", async () => {
  const n = await page.evaluate(() => document.body.innerText.match(/(\d+) gaps/)?.[1]);
  if (Number(n) < 9) throw new Error("expected every Data Analyst skill, got " + n);
  return `${n} steps`;
}, page);

await r.step("back to the gap plan returns the skills-to-improve list", async () => {
  await clickButton(page, "Back to my gap plan");
  await waitText(page, "Skills to improve");
}, page);

await r.step("daily challenge: answer once, see the explanation, then it is closed", async () => {
  await go(page, "/app/daily", 1500);
  await waitText(page, "Submit answer");
  const textBox = await page.$("textarea[aria-label='Your answer']");
  if (textBox) {
    await page.type("textarea[aria-label='Your answer']", "I would check the query plan first and add an index on the filter column.");
  } else {
    const options = await page.$$("main button[type='button']:not([disabled])");
    if (options.length === 0) throw new Error("no answer options or text box");
    await options[0].click();
  }
  await clickButton(page, "Submit answer");
  await page.waitForFunction(() => /Correct|Not this time/.test(document.body.innerText), { timeout: 10000 });
  await page.screenshot({ path: `${SHOTS}/daily-answered.png` });
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(1200);
  const again = await page.evaluate(() => [...document.querySelectorAll("button")].some((b) => b.innerText.startsWith("Submit answer")));
  if (again) throw new Error("a second answer today was allowed on reload");
}, page);

const ok = r.summary(problems);
await browser.close();
process.exit(ok ? 0 : 1);
