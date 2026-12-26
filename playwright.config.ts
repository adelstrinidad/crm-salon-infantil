import { config as loadEnv } from "dotenv";
import { defineConfig, devices } from "@playwright/test";
import { StorageStatePaths } from "./e2e/enums/util/storage";
import { E2E_DATABASE_FILE, E2E_PORT, E2E_DIST_DIR } from "./e2e/config/database";

// Credentials for the suite live in .env.e2e (gitignored) so they are set once
// instead of being typed on every run: E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD,
// E2E_MANAGER_CODE. Anything already exported in the shell wins.
loadEnv({ path: ".env.e2e", override: false, quiet: true });

// E2E config. The suite runs against its OWN server (:3100) and database
// (e2e.db), rebuilt from scratch on every run by scripts/e2e-prepare-db.ts — so
// dev.db and your dev server on :3000 are never touched, and nothing needs
// cleaning up afterwards. Tests run serially (workers:1); within a run specs
// still use Faker + unique time slots to stay independent.
const E2E_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  use: {
    baseURL: E2E_URL,
    timezoneId: "America/Argentina/Buenos_Aires",
    trace: "on-first-retry",
  },
  projects: [
    // Logs in once and saves the admin session.
    { name: "setup", testMatch: "tests/auth.setup.ts" },

    // POM suite — authenticated via stored session.
    {
      name: "e2e",
      testMatch: "tests/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"], storageState: StorageStatePaths.ADMIN },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: `npx tsx scripts/e2e-prepare-db.ts && npx next dev -p ${E2E_PORT}`,
    url: E2E_URL,
    // Always a fresh server on a freshly rebuilt database.
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: `file:./${E2E_DATABASE_FILE}`,
      NEXT_DIST_DIR: E2E_DIST_DIR,
      // Production hosts run in UTC; the app must still keep venue time.
      TZ: "UTC",
      // Never send real mail from a test run, even if the shell exports a key.
      RESEND_API_KEY: "",
    },
  },
});
