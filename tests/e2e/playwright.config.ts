import { defineConfig, devices } from "@playwright/test";

// Not 3000, so a running dev server is never tested (or stopped) by accident.
const PORT = 3100;
const CI = Boolean(process.env.CI);

// Locally, use the Edge that ships with Windows instead of downloading a browser.
const channel = CI ? undefined : (process.env.E2E_CHANNEL ?? "msedge");

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  // The emulators take a few seconds to answer their first requests.
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", testMatch: /mobile\.spec/, use: { ...devices["Pixel 7"], channel } },
  ],
  webServer: {
    // The production build, because that's what gets deployed.
    command: `pnpm --filter @cephalon-forge/web build && pnpm --filter @cephalon-forge/web start --port ${PORT}`,
    cwd: "../..",
    url: `http://localhost:${PORT}`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      // Vercel's functions can't require() ES modules, so neither can the server here.
      NODE_OPTIONS: "--no-experimental-require-module",
      // These win over any .env file, so tests can never reach the real project.
      NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
      NEXT_PUBLIC_FIREBASE_API_KEY: "demo-api-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-cephalon-forge.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-cephalon-forge",
      NEXT_PUBLIC_FIREBASE_APP_ID: "demo-app-id",
      // Typed requests are read by a word-matching stand-in, never the real AI.
      AI_FAKE: "1",
    },
  },
});
