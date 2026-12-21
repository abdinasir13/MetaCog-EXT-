import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/bench",
  retries: 0,
  timeout: 300_000,
  use: { headless: false },
});



