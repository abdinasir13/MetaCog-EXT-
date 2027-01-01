import { defineConfig } from "vitest/config";

export default defineConfig({
  build: { rolldownOptions: { input: "newtab.html" } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    setupFiles: ["tests/unit-setup.ts"],
    testTimeout: 60_000,
    coverage: {
      include: ["src/**/*.ts"],
      exclude: [
        "src/browser-tabs.ts",
        "src/drawing.ts",
        "src/newtab.ts",
        "src/node-buttons.ts",
      ],
      reporter: [["text", { skipFull: false }]],
      thresholds: { statements: 99, branches: 97, functions: 97, lines: 99 },
    },
  },
});
