import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (Playwright).
 * - Local / CI (default): builds nothing itself; starts the already-built app on :3100 against the
 *   test database, seeded by e2e/seed.mts with a test owner, workspaces and BrightBean records.
 * - Live: E2E_BASE_URL=https://… plus E2E_EMAIL, E2E_PASSWORD, E2E_TOTP_SECRET for a dedicated test
 *   account. Tests that need seeded data are skipped there. Nothing ever publishes or sends.
 */
const live = Boolean(process.env.E2E_BASE_URL);
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  outputDir: "e2e-results",
  globalSetup: live ? undefined : "./e2e/global-setup.ts",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop-dark", dependencies: ["setup"], use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, colorScheme: "dark", storageState: "e2e/.auth/owner.json" } },
    { name: "phone-light", dependencies: ["setup"], use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, colorScheme: "light", storageState: "e2e/.auth/owner.json" } },
  ],
  webServer: live
    ? undefined
    : { command: "pnpm exec next start -p 3100 -H 127.0.0.1", url: "http://127.0.0.1:3100/api/health", reuseExistingServer: !process.env.CI, timeout: 120_000, env: { PUBLIC_APP_URL: "http://127.0.0.1:3100" } },
});
