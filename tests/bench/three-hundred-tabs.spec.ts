import type { BrowserContext, Page } from "@playwright/test";
import { expect, startMadeUpSite, test } from "../extension.ts";

const processLimit = 8;

test.use({
  browserFlags: [
    `--renderer-process-limit=${String(processLimit)}`,
    "--start-maximized",
  ],
});

test("with 300 loaded tabs, the graph is usable within 1 second", async ({
  context,
  metacog,
}) => {
  const tabCount = 300;
  const runCount = 5;
  const limitMs = 1000;
  await showNewTabPromptInAnotherWindow(metacog);
  using site = await startMadeUpSite();
  const urls = Array.from({ length: tabCount }, (_, index) =>
    site.pageTitled(`Made-up page number ${String(index + 1)}`),
  );
  await metacog.evaluate(async (urls) => {
    for (const url of urls) await chrome.tabs.create({ url, active: false });
  }, urls);
  expect(
    await countPageProcesses(context),
    "Chrome ignored the limit on page processes",
  ).toBeLessThanOrEqual(processLimit);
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
  await expect
    .poll(() => metacog.evaluate(countGroupedTabs), {
      timeout: 120_000,
      intervals: [1000],
    })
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
      .poll(() =>
        page.evaluate(() =>
          globalThis.latestDrawing?.tabCounts.reduce(
            (sum, { text }) => sum + Number(text),
            0,
          ),
        ),
      )
      .toBe(tabCount);
    const usable = await page.evaluate(() => globalThis.latestDrawing);
    if (!usable) throw new Error("The graph wasn't drawn");
    expect(usable.circles).toEqual([]);
    expect(usable.tabCounts).toHaveLength(usable.taskCircles.length);
    timesMs.push(Math.round(usable.drawnAtMs - openedAtMs));

    await page.waitForTimeout(500);
    const later = await page.evaluate(() => globalThis.latestDrawing);
    expect(later?.taskCircles).toEqual(usable.taskCircles);
    expect(
      await page.evaluate(() => innerWidth),
      "The test window was minimized",
    ).toBeGreaterThan(0);

    const taskIndex = run % usable.taskCircles.length;
    const task = usable.taskCircles[taskIndex];
    const tabsInTask = Number(usable.tabCounts[taskIndex].text);
    await page.mouse.click(task.x, task.y);
    await expect
      .poll(() => page.evaluate(() => globalThis.latestDrawing?.circles.length))
      .toBe(tabsInTask);
    const opened = await page.evaluate(() => globalThis.latestDrawing);
    if (!opened) throw new Error("The task wasn't drawn");
    expect(opened.lines).toHaveLength(tabsInTask);

    const tabIndex = (run * 70) % tabsInTask;
    const button = page
      .locator("button:not([aria-roledescription])")
      .nth(tabIndex);
    const title = await button.textContent();
    const circle = opened.circles[tabIndex];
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

async function countGroupedTabs(): Promise<number> {
  type Saved = { tasks: { pages: unknown[]; waitsFor?: string }[] };
  const { tasks: saved } = await chrome.storage.local.get<{ tasks?: Saved }>(
    "tasks",
  );
  return (saved?.tasks ?? [])
    .filter(({ waitsFor }) => waitsFor !== "grouping")
    .reduce((count, { pages }) => count + pages.length, 0);
}

async function showNewTabPromptInAnotherWindow(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const otherWindow = await chrome.windows.create({ state: "minimized" });
    if (otherWindow?.id === undefined) throw new Error("The window has no id");
    await chrome.windows.remove(otherWindow.id);
  });
}

async function countPageProcesses(context: BrowserContext): Promise<number> {
  const session = await context.browser()?.newBrowserCDPSession();
  if (!session) throw new Error("The browser can't list its processes");
  const { processInfo } = await session.send("SystemInfo.getProcessInfo");
  return processInfo.filter(({ type }) => type === "renderer").length;
}
