import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "8080";
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;
const isCI = !!process.env.CI;
// Sandbox lacks OS deps (libatk, libicu, etc.) for firefox/webkit — enable
// them only when SMOKE_ALL_BROWSERS=1 (typically on the ops host / CI).
const allBrowsers = process.env.SMOKE_ALL_BROWSERS === "1";

const chromiumLaunch =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || !isCI
    ? {
        executablePath:
          process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
          "/chromium-1194/chrome-linux/chrome",
      }
    : undefined;

export default defineConfig({
  testDir: "./tests/smoke",
  testMatch: ["**/*.smoke.ts"],
  fullyParallel: true,
  retries: 1,
  reporter: [["list"], ["json", { outputFile: "tests/.artifacts/smoke.json" }]],
  outputDir: "tests/.artifacts/smoke",
  use: { baseURL: BASE_URL, trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: chromiumLaunch },
    },
    ...(allBrowsers
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
});
