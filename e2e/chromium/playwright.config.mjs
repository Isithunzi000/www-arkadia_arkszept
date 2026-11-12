import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORK = path.resolve(process.env.ARKSZEPT_E2E_WORKDIR || path.join(tmpdir(), "arkszept-chromium"));

export default defineConfig({
  testDir: path.join(HERE, "specs"),
  testMatch: "**/*.spec.mjs",
  outputDir: path.join(WORK, "test-results"),
  globalSetup: path.join(HERE, "global-setup.mjs"),
  globalTeardown: path.join(HERE, "global-teardown.mjs"),
  globalTimeout: 60 * 60 * 1000,
  timeout: 120000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: path.join(WORK, "playwright-report.json") }],
    [path.join(HERE, "reporters", "tap-reporter.mjs")],
  ],
  use: {
    actionTimeout: 15000,
    navigationTimeout: 60000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
});
