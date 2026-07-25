import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "8080";
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;

// Dedicated smoke config: runs the tiny public-surface smoke across
// chromium, firefox, and webkit. Kept separate from the main config
// (which pins the sandbox chromium binary) so CI/self-hosted runs can
// exercise all three engines.
export default defineConfig({
  testDir: "./tests/smoke",
  testMatch: ["**/*.smoke.ts"],
  fullyParallel: true,
  retries: 1,
  reporter: [["list"], ["json", { outputFile: "tests/.artifacts/smoke.json" }]],
  outputDir: "tests/.artifacts/smoke",
  use: { baseURL: BASE_URL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
