import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const redMain = readFileSync(".github/workflows/red-main.yml", "utf8");
const ci = readFileSync(".github/workflows/ci.yml", "utf8");

test("the steps watched for flaky tests are the CI steps that run them", () => {
  const watched = [...redMain.matchAll(/\. == "([^"]+)"/g)].map(
    ([, name]) => name,
  );
  expect(watched).toEqual(["Check", "Browser tests"]);
  expect(ci).toMatch(/- name: Check\r?\n\s+run: pnpm run check\r?\n/);
  expect(ci).toMatch(
    /- name: Browser tests\r?\n\s+run: pnpm run test:e2e\r?\n/,
  );
});
