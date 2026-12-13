import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;
const PG_PORT = 54329;
const GITHUB_PORT = 3299;
export const E2E_DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PG_PORT}/postgres?sslmode=disable`;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /quota\.spec/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: /quota\.spec/ },
    // Quota exhaustion pauses sharing server-wide for a minute, so it runs last, on its own.
    {
      name: "quota",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /quota\.spec/,
      dependencies: ["desktop", "phone"],
    },
  ],
  webServer: [
    { command: `PG_PORT=${PG_PORT} bash e2e/servers/postgres.sh`, port: PG_PORT, reuseExistingServer: false },
    {
      command: `PORT=${GITHUB_PORT} node e2e/servers/mock-github.mjs`,
      url: `http://127.0.0.1:${GITHUB_PORT}/health`,
      reuseExistingServer: false,
    },
    {
      // Production build, so the real Content-Security-Policy and caching are tested.
      command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        NEXT_TELEMETRY_DISABLED: "1",
        APP_URL: `http://localhost:${PORT}`,
        DATABASE_URL: E2E_DATABASE_URL,
        AUTH_SECRET: "e2e-only-session-signing-value-not-used-anywhere-else",
        AUTH_GITHUB_ID: "e2e-client",
        AUTH_GITHUB_SECRET: "e2e-client-value",
        GITHUB_TEST_BASE_URL: `http://127.0.0.1:${GITHUB_PORT}`,
      },
    },
  ],
});
