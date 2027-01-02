import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import { noComments } from "./lint/no-comments.ts";

export default defineConfig(
  globalIgnores([
    ".claude/worktrees/",
    "dist/",
    "docs/",
    "lint/canary/",
    "model/runtime/runtime.mjs",
    "test-results/",
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    linterOptions: { noInlineConfig: true },
    plugins: { metacog: { rules: { "no-comments": noComments } } },
    rules: { "metacog/no-comments": "error" },
  },
  {
    files: ["src/domain/**", "lint/canary/outside-domain.ts"],
    languageOptions: {
      globals: { URL: "readonly" },
      parserOptions: { lib: ["es2024"] },
    },
    rules: {
      "no-undef": "error",
      "no-restricted-globals": [
        "error",
        { name: "Date", message: "Take the time as an argument." },
        { name: "globalThis", message: "Take what you need as an argument." },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Take the random number as an argument.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\./[^/]+\\.ts$|d3-force$)",
              message: "Import only files in src/domain and d3-force.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression",
          message: "Import at the top of the file.",
        },
      ],
    },
  },
  {
    files: ["tests/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[property.name=/^(only|skip|skipIf|runIf|todo|fixme)$/]",
          message: "Every test must run. Remove this filter.",
        },
        {
          selector: "Property[key.name=/^(only|skip|todo)$/]",
          message: "Every test must run. Remove this option.",
        },
      ],
    },
  },
);
