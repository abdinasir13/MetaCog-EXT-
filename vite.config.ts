import { readFile } from "node:fs/promises";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      name: "ship-the-licenses",
      async generateBundle() {
        for (const [fileName, path] of [
          ["model-license.txt", "model/LICENSE"],
          ["runtime-license.txt", "model/runtime/LICENSE"],
          ["runtime-notices.txt", "model/runtime/ThirdPartyNotices.txt"],
        ]) {
          this.emitFile({
            type: "asset",
            fileName: `assets/${fileName}`,
            source: await readFile(path),
          });
        }
      },
    },
  ],
  build: {
    assetsInlineLimit: 0,
    license: { fileName: "assets/package-licenses.md" },
    rolldownOptions: {
      input: { newtab: "newtab.html", background: "src/background.ts" },
      output: {
        entryFileNames: ({ name }) =>
          name === "background" ? "background.js" : "assets/[name]-[hash].js",
      },
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    setupFiles: ["tests/unit-setup.ts"],
    testTimeout: 60_000,
    coverage: {
      include: ["src/**/*.ts"],
      exclude: [
        "src/background.ts",
        "src/browser-storage.ts",
        "src/browser-tabs.ts",
        "src/drawing.ts",
        "src/newtab.ts",
        "src/node-buttons.ts",
        "src/node-menu.ts",
      ],
      reporter: [["text", { skipFull: false }]],
      thresholds: { statements: 99, branches: 97, functions: 97, lines: 99 },
    },
  },
});
