import { defineConfig, devices } from "@playwright/test";

// Smoke tests run against the built site (build/client), served by
// e2e/serve-build.mjs the way Vercel serves it: real 404s, the SPA fallback
// for /admin and /discover/:slug, and the vercel.json headers. They run in CI
// only (see .github/workflows/ci.yml, job "e2e") because they need a local
// Supabase stack and a Chromium download.
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    // Optional: run a locally installed Chrome instead of Playwright's own
    // Chromium (for example E2E_CHROME=/usr/bin/google-chrome). CI leaves it
    // unset and uses the Chromium that `playwright install` downloads.
    ...(process.env.E2E_CHROME
      ? { launchOptions: { executablePath: process.env.E2E_CHROME } }
      : {}),
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
        hasTouch: true,
      },
    },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: `node e2e/serve-build.mjs build/client ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
