import { defineConfig, devices } from "@playwright/test";

const port = 3100;

/**
 * End-to-end tests in a real browser against the built app and a fresh database. Needs a built app (`pnpm build` and
 * `pnpm build:migrate`) and a PostgreSQL server in E2E_ADMIN_URL (see e2e/start.mjs).
 */
export default defineConfig({
  testDir: "./e2e",
  // The tests are one story, each step builds on the one before
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node e2e/start.mjs",
    url: `http://localhost:${port}/api/v1/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: { E2E_PORT: String(port) },
  },
});
