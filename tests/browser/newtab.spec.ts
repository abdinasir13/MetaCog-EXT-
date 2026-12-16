import type { Page } from "@playwright/test";
import {
  drawnNodeCount,
  drawnTitles,
  expect,
  pageTitled,
  test,
} from "../extension.ts";

const firstWindow = ["Bike repair", "Night trains"];
const secondWindow = ["Garden plans", "Paint colors", "Soup recipes"];
const allTitles = [...firstWindow, ...secondWindow].sort();

test("a new tab shows the graph page", async ({ metacog }) => {
  await expect(metacog).toHaveTitle("MetaCog");
  await expect(metacog.locator("canvas")).toBeVisible();
});

test("Chrome grants only tabs and replacing the new-tab page", async ({
  metacog,
}) => {
  const granted = await metacog.evaluate(() => chrome.permissions.getAll());

  expect({
    origins: granted.origins,
    permissions: granted.permissions?.sort(),
  }).toEqual({ origins: [], permissions: ["newTabPageOverride", "tabs"] });
});

test("five tabs in two windows give exactly five titled nodes", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await metacog.evaluate(() => chrome.tabs.create({ active: false }));

  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  expect(await drawnNodeCount(metacog)).toBe(5);
});

test("selecting a node goes to its tab in another window", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  expect(await tabInFront(metacog)).toBe("MetaCog");

  const node = await metacog.evaluate(() =>
    globalThis.latestDrawing?.titles.find(
      ({ text }) => text === "Paint colors",
    ),
  );
  if (!node) throw new Error("The node wasn't drawn");
  await metacog.mouse.click(node.x + 5, node.y);

  await expect.poll(() => tabInFront(metacog)).toBe("Paint colors");
});

test("pointing at a shortened title shows all of it", async ({ metacog }) => {
  const longTitle = "Every bus, tram, and ferry timetable ".repeat(3).trim();
  await metacog.evaluate(
    (url) => chrome.tabs.create({ url, active: false }),
    pageTitled(longTitle),
  );
  await expect
    .poll(async () => (await drawnTitles(metacog)).at(0))
    .toMatch(/^Every bus.*…$/);

  const circle = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles[0],
  );
  if (!circle) throw new Error("The node wasn't drawn");
  await metacog.mouse.move(circle.x, circle.y);

  await expect.poll(() => drawnTitles(metacog)).toContain(longTitle);
});

test("opening and closing a tab redraws within 500 ms without a reload", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  const loadedAt = await metacog.evaluate(() => performance.timeOrigin);

  const times = await metacog.evaluate(async (url) => {
    const now = () => performance.timeOrigin + performance.now();
    const drawnAfter = async (startMs: number, isDrawn: () => boolean) => {
      while (!isDrawn()) await new Promise(requestAnimationFrame);
      return (globalThis.latestDrawing?.drawnAtMs ?? Infinity) - startMs;
    };
    const nodeCount = () => globalThis.latestDrawing?.circles.length ?? 0;
    const isTitleDrawn = () =>
      globalThis.latestDrawing?.titles.some(({ text }) => text === "Added") ??
      false;
    const titleReported = new Promise<number>((resolve) => {
      chrome.tabs.onUpdated.addListener((_tabId, change) => {
        if (change.title === "Added") resolve(now());
      });
    });

    const countBefore = nodeCount();
    const openedAtMs = now();
    const opening = chrome.tabs.create({ url, active: false });
    const nodeMs = await drawnAfter(
      openedAtMs,
      () => nodeCount() === countBefore + 1,
    );
    const titleMs = await drawnAfter(await titleReported, isTitleDrawn);

    const { id } = await opening;
    if (id === undefined) throw new Error("The tab has no id");
    const closedAtMs = now();
    await chrome.tabs.remove(id);
    const closeMs = await drawnAfter(
      closedAtMs,
      () => nodeCount() === countBefore,
    );
    return { nodeMs, titleMs, closeMs };
  }, pageTitled("Added"));

  expect(times.nodeMs).toBeLessThan(500);
  expect(times.titleMs).toBeLessThan(500);
  expect(times.closeMs).toBeLessThan(500);
  expect(await drawnTitles(metacog)).toEqual(allTitles);
  expect(await metacog.evaluate(() => performance.timeOrigin)).toBe(loadedAt);
});

test("the keyboard alone reaches every node and selects one in another window", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  await metacog.bringToFront();

  await metacog.keyboard.press("Tab");
  const reached = new Set<string>();
  for (let step = 0; step < allTitles.length; step += 1) {
    reached.add(await focusedTitle(metacog));
    await expect.poll(() => ringIsOnFocusedNode(metacog)).toBe(true);
    await metacog.keyboard.press("ArrowRight");
  }
  expect([...reached].sort()).toEqual(allTitles);

  while ((await focusedTitle(metacog)) !== "Soup recipes") {
    await metacog.keyboard.press("ArrowRight");
  }
  await metacog.keyboard.press("Enter");

  await expect.poll(() => tabInFront(metacog)).toBe("Soup recipes");
});

test("the graph is one stop for the Tab key", async ({ metacog }) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);

  expect(
    await metacog.evaluate(
      () =>
        [...document.querySelectorAll("button")].filter(
          ({ tabIndex }) => tabIndex === 0,
        ).length,
    ),
  ).toBe(1);
});

test("closing the focused node's tab moves focus to another node", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  const closed = await focusedTitle(metacog);

  await metacog.evaluate(async (title) => {
    const tab = (await chrome.tabs.query({})).find(
      (tab) => tab.title === title,
    );
    if (tab?.id !== undefined) await chrome.tabs.remove(tab.id);
  }, closed);

  const left = allTitles.filter((title) => title !== closed);
  await expect.poll(() => drawnTitles(metacog)).toEqual(left);
  expect(left).toContain(await focusedTitle(metacog));
  await expect.poll(() => ringIsOnFocusedNode(metacog)).toBe(true);
});

async function openFiveTabs(page: Page): Promise<void> {
  await page.evaluate(
    async ({ first, second }) => {
      const here = await chrome.windows.getCurrent();
      for (const url of first) await chrome.tabs.create({ url, active: false });
      await chrome.windows.create({ url: second, focused: false });
      if (here.id !== undefined) {
        await chrome.windows.update(here.id, { focused: true });
      }
    },
    {
      first: firstWindow.map(pageTitled),
      second: secondWindow.map(pageTitled),
    },
  );
}

async function tabInFront(page: Page): Promise<string | undefined> {
  return page.evaluate(async () => {
    const { id } = await chrome.windows.getLastFocused();
    const [tab] = await chrome.tabs.query({ windowId: id, active: true });
    return tab.title;
  });
}

async function focusedTitle(page: Page): Promise<string> {
  return page.evaluate(() => document.activeElement?.textContent ?? "");
}

async function ringIsOnFocusedNode(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const drawing = globalThis.latestDrawing;
    const focused = document.activeElement?.textContent;
    const title = drawing?.titles.find(({ text }) => text === focused);
    const rings = drawing?.circles.filter(({ filled }) => !filled) ?? [];
    return (
      title !== undefined &&
      rings.length === 1 &&
      Math.abs(rings[0].y - title.y) < 1 &&
      rings[0].x < title.x &&
      title.x - rings[0].x < 20
    );
  });
}
