import { appendFileSync, readFileSync } from "node:fs";

const { stats } = JSON.parse(readFileSync("tests/.artifacts/results.json", "utf8"));
const counts = [stats.expected, stats.unexpected, stats.flaky, stats.skipped];
if (counts.some((value) => !Number.isSafeInteger(value) || value < 0)) {
  throw new Error("Playwright report does not contain valid outcome counts.");
}

if (process.argv.includes("--summary")) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Playwright\n\nPassed: ${stats.expected}, failed: ${stats.unexpected}, flaky: ${stats.flaky}, skipped: ${stats.skipped}.\n`,
  );
} else if (stats.expected === 0 || stats.unexpected || stats.flaky || stats.skipped) {
  throw new Error("Required Playwright run is incomplete, failed, or flaky.");
}
