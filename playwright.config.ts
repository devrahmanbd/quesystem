import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "8080";
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;
const isCI = !!process.env.CI;
// Local visual runs can direct artifacts outside the watched Vite workspace.
// CI remains on the repository path for report collection.
const artifactsRoot = process.env.PLAYWRIGHT_ARTIFACTS_DIR ?? "tests/.artifacts";
const localChromium =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
  (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : "/chromium-1194/chrome-linux/chrome");

export default defineConfig({
  testDir: "./tests",
  testMatch: ["e2e/**/*.spec.ts", "perf/**/*.spec.ts"],
  fullyParallel: false,
  // Global default: 1 retry in CI. Specific flaky specs can opt into more via
  // `test.describe.configure({ retries: N })` inside the file.
  retries: isCI ? 2 : 0,
  // 60s per-test budget: Playwright's 30s default is exactly the sign-in
  // helper's own waitForURL timeout (tests/e2e/fixtures/auth.ts), so under
  // full-suite CI load a slow sign-in consumed the entire test budget and
  // cascaded into skipped serial sign-ins + dozens of storage-state ENOENT
  // failures (run 47581692241). Assertions keep their own explicit timeouts.
  timeout: 60_000,
  reporter: [
    ["list"],
    ["./tests/reporters/retry-diagnostics.ts"],
    ["html", { outputFolder: `${artifactsRoot}/report`, open: "never" }],
    ["junit", { outputFile: `${artifactsRoot}/junit.xml` }],
    ["json", { outputFile: `${artifactsRoot}/results.json` }],
  ],
  outputDir: `${artifactsRoot}/results`,
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    viewport: { width: 1280, height: 900 },
  },
  // Capture browser console + page errors into the trace for fast triage.
  expect: {
    toHaveScreenshot: {
      // Allow ~0.3% pixel drift for fonts/anti-aliasing across CI runners.
      maxDiffPixelRatio: 0.003,
      animations: "disabled",
    },
  },
  projects: [
    // Auth setup runs once, before every dependent project, and produces the
    // persona storage states (tests/.artifacts/*.json) that specs consume.
    // Without it the states were produced only as a side effect of
    // personas.spec.ts' serial sign-in describe, so any consumer scheduled
    // earlier — or a single sign-in timeout aborting the serial group —
    // failed with storage-state ENOENT instead of the real cause.
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        // Local sandbox ships chromium-1194; CI uses the Playwright-managed binary.
        launchOptions:
          process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || !isCI
            ? {
                executablePath: localChromium,
              }
            : undefined,
      },
    },
  ],
});
