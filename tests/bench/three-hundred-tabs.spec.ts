import type { BrowserContext, Page } from "@playwright/test";
import { searchText } from "../../src/domain/search.ts";
import {
  expect,
  extensionPath,
  startMadeUpSite,
  stopBackgroundCode,
  test,
} from "../extension.ts";
import { sessionsIn } from "../model-comparison/sessions.ts";
import { recordExtensionMemory } from "./memory.ts";

type Saved = {
  tasks: { waitsFor?: string; pages: { tabId?: number }[] }[];
};

const madeUpPages = sessionsIn(
  new URL("../sessions/tuning/", import.meta.url),
).flat();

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

test.describe("grouping", () => {
  test.use({
    browserFlags: [
      `--renderer-process-limit=${String(processLimit)}`,
      "--start-maximized",
      "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE *.localhost",
    ],
  });

  test("300 tabs open at install are grouped within 30 seconds while the graph works, then each new search within 2 seconds, in 300 MB", async ({
    profile,
  }) => {
    const tabCount = 300;
    const runCount = 5;
    const installLimitMs = 30_000;
    const searchLimitMs = 2000;
    const memoryLimitMb = 300;
    const pages = madeUpPages.filter((page) => !isSearch(page));
    const searches = madeUpPages.filter(isSearch).map(({ address }) => address);
    const context = await profile.launchBrowserWithoutMetacog();
    const devTools = await context.browser()?.newBrowserCDPSession();
    if (!devTools) throw new Error("The browser can't be controlled");
    using site = await startMadeUpSite();
    await context.pages()[0].goto(site.pageLike(pages[0]));
    for (let opened = 1; opened < tabCount; opened += 1) {
      await devTools.send("Target.createTarget", {
        url: site.pageLike(pages[opened]),
        background: true,
      });
      if (opened % 50 === 49) await waitForTitles(context, opened + 1);
    }

    const installedAtMs = performance.now();
    await devTools.send("Extensions.loadUnpacked", { path: extensionPath });
    const metacog = await context.newPage();
    await metacog.goto("chrome://newtab");
    await expect
      .poll(() =>
        metacog.evaluate(() => globalThis.latestDrawing?.circles.length),
      )
      .toBe(tabCount);
    const memory = recordExtensionMemory(devTools, "install");
    const node = metacog.locator("button").nth(200);
    const title = await node.textContent();
    await node.press("Enter");
    await expect.poll(() => activeTitle(metacog)).toBe(title);
    expect(
      await metacog.evaluate(countGroupedTabs),
      "Grouping ended before the graph was tried",
    ).toBeLessThan(tabCount);
    await expect
      .poll(() => metacog.evaluate(countGroupedTabs), {
        timeout: 120_000,
        intervals: [100],
      })
      .toBe(tabCount);
    const installMs = Math.round(performance.now() - installedAtMs);

    const runningMs: number[] = [];
    const stoppedMs: number[] = [];
    for (let run = 0; run < runCount; run += 1) {
      memory.startPart(`new search ${String(run + 1)}`);
      runningMs.push(await timeSearch(metacog, searches[2 * run]));
      memory.startPart(`new search after stop ${String(run + 1)}`);
      await stopBackgroundCode(context, metacog);
      stoppedMs.push(await timeSearch(metacog, searches[2 * run + 1]));
    }

    const memorySamples = await memory.stop();
    const [highest] = memorySamples;
    const median = memorySamples[Math.floor(memorySamples.length / 2)];

    console.log(`Grouping 300 tabs at install: ${String(installMs)} ms`);
    console.log(`New search: ${runningMs.join(", ")} ms`);
    console.log(`New search after a stop: ${stoppedMs.join(", ")} ms`);
    console.log(
      `Memory: highest ${String(highest.totalMb)} MB, median ${String(median.totalMb)} MB`,
    );
    for (const { during, totalMb, eachProcessMb } of memorySamples.slice(
      0,
      5,
    )) {
      console.log(
        `${String(totalMb)} MB (${eachProcessMb.join(" + ")}) during ${during}`,
      );
    }
    expect.soft(installMs).toBeLessThanOrEqual(installLimitMs);
    expect.soft(Math.max(...runningMs)).toBeLessThanOrEqual(searchLimitMs);
    expect.soft(Math.max(...stoppedMs)).toBeLessThanOrEqual(searchLimitMs);
    expect.soft(highest.totalMb).toBeLessThanOrEqual(memoryLimitMb);
  });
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

function isSearch({ address }: { address: string }): boolean {
  return searchText(address) !== undefined;
}

async function waitForTitles(
  context: BrowserContext,
  count: number,
): Promise<void> {
  const countTitles = async () => {
    const titles = await Promise.all(context.pages().map((it) => it.title()));
    return titles.filter(Boolean).length;
  };
  await expect.poll(countTitles, { timeout: 60_000 }).toBe(count);
}

async function activeTitle(metacog: Page): Promise<string | undefined> {
  return metacog.evaluate(async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    return tab.title;
  });
}

async function timeSearch(metacog: Page, url: string): Promise<number> {
  return metacog.evaluate(async (url) => {
    const reported = new Promise<{ id?: number; atMs: number }>((resolve) => {
      chrome.tabs.onCreated.addListener(function onCreated({ id }) {
        chrome.tabs.onCreated.removeListener(onCreated);
        resolve({ id, atMs: performance.now() });
      });
    });
    const savedAtMs = new Map<number, number>();
    const onSaved = ({ tasks }: Record<string, { newValue?: unknown }>) => {
      const saved = tasks.newValue as Saved;
      for (const { waitsFor, pages } of saved.tasks) {
        for (const { tabId = -1 } of waitsFor === "grouping" ? [] : pages) {
          if (!savedAtMs.has(tabId)) savedAtMs.set(tabId, performance.now());
        }
      }
    };
    chrome.storage.local.onChanged.addListener(onSaved);
    await chrome.tabs.create({ url, active: false });
    const { id = -1, atMs } = await reported;
    while (!savedAtMs.has(id)) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    chrome.storage.local.onChanged.removeListener(onSaved);
    await chrome.tabs.remove(id);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return Math.round((savedAtMs.get(id) ?? Infinity) - atMs);
  }, url);
}
