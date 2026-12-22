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
