import { resolve } from "node:path";
import { chromium, expect, test as base } from "@playwright/test";

const extensionPath = resolve("dist");

const test = base.extend({
  context: async ({ headless }, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      headless,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
    await use(context);
    await context.close();
  },
});

test("a new tab shows the placeholder", async ({ page }) => {
  await page.goto("chrome://newtab");

  await expect(page).toHaveTitle("MetaCog");
  await expect(page.getByRole("heading")).toHaveText(
    "Your task graph will appear here",
  );
});

test("Chrome grants nothing beyond replacing the new-tab page", async ({
  page,
}) => {
  await page.goto("chrome://newtab");

  const granted = await page.evaluate(() => chrome.permissions.getAll());

  expect(granted).toEqual({ origins: [], permissions: ["newTabPageOverride"] });
});
