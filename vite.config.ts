import { defineConfig } from "vitest/config";

export default defineConfig({
  build: { rolldownOptions: { input: "newtab.html" } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      include: [
        "src/graph.ts",
        "src/title.ts",
        "src/focus.ts",
        "src/layout.ts",
        "src/scheduling.ts",
      ],
      reporter: [["text", { skipFull: false }]],
      thresholds: { statements: 99, branches: 97, functions: 97, lines: 99 },
    },
  },
});
