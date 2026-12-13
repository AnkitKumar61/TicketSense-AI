import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: {
    actionTimeout: 12000,
    baseURL: "http://127.0.0.1:" + (process.env.DEMO_WEB_PORT || 5173),
    channel: process.env.BROWSER_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
  },
});
