import { createServer } from "node:http";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "../extension.ts";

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

async function startMadeUpSite(): Promise<
  Disposable & { pageTitled: (title: string) => string }
> {
  const server = createServer(({ url = "" }, response) => {
    response.setHeader("content-type", "text/html");
    response.end(`<title>${decodeURIComponent(url.slice(1))}</title>`);
  });
  await new Promise<void>((started) => {
    server.listen(0, "127.0.0.1", started);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The made-up site has no port");
  }
  const site = `http://127.0.0.1:${String(address.port)}`;
  return {
    pageTitled: (title) => `${site}/${encodeURIComponent(title)}`,
    [Symbol.dispose]: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

async function countPageProcesses(context: BrowserContext): Promise<number> {
  const session = await context.browser()?.newBrowserCDPSession();
  if (!session) throw new Error("The browser can't list its processes");
  const { processInfo } = await session.send("SystemInfo.getProcessInfo");
  return processInfo.filter(({ type }) => type === "renderer").length;
}
