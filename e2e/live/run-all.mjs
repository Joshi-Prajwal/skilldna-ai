// Runs every live browser suite against a running app, one after another.
//   node live/run-all.mjs                         headless, fast
//   HEADLESS=false SLOWMO=80 node live/run-all.mjs   a visible browser you can watch
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP, FIXTURES } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const all = [
  "t1_auth_dashboard", "t2_plan_learn_daily", "t3_mock_interview",
  "t4_profile_bot_ui", "t5_account", "t7_mobile_speech", "t8_navigation_ui",
];
// ONLY=t2,t3 runs just those suites.
const only = (process.env.ONLY || "").split(",").map((x) => x.trim()).filter(Boolean);
const suites = only.length ? all.filter((n) => only.some((o) => n.startsWith(o))) : all;

const missing = [["MY_RESUME_PDF", FIXTURES.myResume], ["MY_CERT_IMAGE", FIXTURES.myCertificate]].filter(([, p]) => !fs.existsSync(p));
if (missing.length) {
  console.error("Missing files the suites upload:\n" + missing.map(([k, p]) => `  ${k} -> ${p}`).join("\n"));
  console.error("\nSet them to your own resume PDF and one certificate image. See live/README.md.");
  process.exit(2);
}
try {
  const res = await fetch(APP, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(String(res.status));
} catch {
  console.error(`The app is not answering at ${APP}. Start the backend and the frontend dev server first (see live/README.md).`);
  process.exit(2);
}

let failed = 0;
for (const name of suites) {
  console.log(`\n== ${name}`);
  const r = spawnSync(process.execPath, [path.join(here, `${name}.mjs`)], { stdio: "inherit", env: process.env });
  if (r.status !== 0) failed += 1;
}
console.log(failed ? `\n${failed} suite(s) had failures.` : "\nAll live suites passed.");
process.exit(failed ? 1 : 0);
