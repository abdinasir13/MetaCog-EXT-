import type { Page } from "@playwright/test";
import { expect, pageTitled, test } from "../extension.ts";

test.use({ browserFlags: ["--renderer-process-limit=8", "--start-maximized"] });

test("with 300 loaded tabs, the graph is usable within 1 second", async ({
  context,
  metacog,
}) => {
  const tabCount = 300;
  const runCount = 5;
  const limitMs = 1000;
  await showNewTabPromptInAnotherWindow(metacog);
  const urls = Array.from({ length: tabCount }, (_, index) =>
    pageTitled(`Made-up page number ${String(index + 1)}`),
  );
  await metacog.evaluate(async (urls) => {
    for (const url of urls) await chrome.tabs.create({ url, active: false });
  }, urls);
  await expect
    .poll(
      () =>
        metacog.evaluate(async () => {
          const tabs = await chrome.tabs.query({ status: "complete" });
          return tabs.filter(({ title, discarded }) =>
            Boolean(title?.startsWith("Made-up") && !discarded),
          ).length;
        }),
      { timeout: 120_000, intervals: [1000] },
    )
    .toBe(tabCount);
  await metacog.waitForTimeout(5000);

  const timesMs: number[] = [];
  for (let run = 0; run < runCount; run += 1) {
    const opening = context.waitForEvent("page");
    const openedAtMs = await metacog.evaluate(async () => {
      await chrome.windows.update(chrome.windows.WINDOW_ID_CURRENT, {
        state: "maximized",
      });
      const startMs = performance.timeOrigin + performance.now();
      await chrome.tabs.create({});
      return startMs;
    });
    const page = await opening;
    await expect
      .poll(() => page.evaluate(() => globalThis.latestDrawing?.circles.length))
      .toBe(tabCount);
    const usable = await page.evaluate(() => globalThis.latestDrawing);
    if (!usable) throw new Error("The graph wasn't drawn");
    timesMs.push(Math.round(usable.drawnAtMs - openedAtMs));

    await page.waitForTimeout(500);
    const later = await page.evaluate(() => globalThis.latestDrawing);
    expect(later?.circles).toEqual(usable.circles);
    expect(
      await page.evaluate(() => innerWidth),
      "The test window was minimized",
    ).toBeGreaterThan(0);

    const button = page.locator("button").nth(run * 70);
    const title = await button.textContent();
    const circle = usable.circles[run * 70];
    await page.mouse.click(circle.x, circle.y);
    await expect
      .poll(() =>
        metacog.evaluate(
          async () =>
            (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
              .title,
        ),
      )
      .toBe(title);
    await page.close();
  }

  const medianMs = timesMs.toSorted((a, b) => a - b)[Math.floor(runCount / 2)];
  console.log(`Runs: ${timesMs.join(", ")} ms. Median: ${String(medianMs)} ms`);
  expect(medianMs).toBeLessThanOrEqual(limitMs);
});

async function showNewTabPromptInAnotherWindow(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const otherWindow = await chrome.windows.create({ state: "minimized" });
    if (otherWindow?.id === undefined) throw new Error("The window has no id");
    await chrome.windows.remove(otherWindow.id);
  });
}
