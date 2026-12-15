import { defineConfig } from "vitest/config";

export default defineConfig({
  build: { rolldownOptions: { input: "newtab.html" } },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
