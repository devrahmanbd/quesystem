import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();

const outDir = "/opt/saas-launchpad/app/ui-audit";

const errors = [];

async function screenshot(label, url, path) {
  try {
    console.log(`Navigating to ${url}...`);
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    await page.screenshot({ path, fullPage: true });
    console.log(`  OK: ${label}`);
  } catch (e) {
    console.error(`  FAIL: ${label} — ${e.message}`);
    errors.push(`${label}: ${e.message}`);
    // take whatever we got
    try {
      await page.screenshot({ path });
    } catch (_) {}
  }
}

await screenshot(
  "Landing page",
  "https://app.flamelearner.com/",
  `${outDir}/landing-page-current.png`,
);
await screenshot(
  "Auth / login page",
  "https://app.flamelearner.com/auth",
  `${outDir}/auth-page-current.png`,
);
await screenshot(
  "Pricing page",
  "https://app.flamelearner.com/pricing",
  `${outDir}/pricing-current.png`,
);

await browser.close();

console.log("\n--- File sizes ---");
const { readdirSync, statSync } = await import("fs");
for (const f of readdirSync(outDir)) {
  if (f.endsWith(".png")) {
    const s = statSync(`${outDir}/${f}`);
    console.log(`  ${f}: ${(s.size / 1024).toFixed(1)} KB`);
  }
}

if (errors.length > 0) {
  console.log("\n--- Errors ---");
  for (const e of errors) console.log(`  ${e}`);
  process.exit(1);
}
