import { defineConfig, devices } from "@playwright/test";

const PORT = 3111;

export default defineConfig({
  testDir: "tests/e2e",
  use: { ...devices["Pixel 7"], channel: "chrome", baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: {
    // The real production build, on a throwaway database.
    command: `rm -f test-results/e2e.db* && mkdir -p test-results && pnpm db:migrate && pnpm build && pnpm start -p ${PORT}`,
    env: { TURSO_DATABASE_URL: "file:test-results/e2e.db", TRIP_CREATION_CODE: "purple otter 42" },
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
  // Playwright empties this folder at the start, so keep it apart from the database.
  outputDir: "test-results/output",
});
