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

test("focusing a shortened title with the keyboard shows all of it", async ({
  metacog,
}) => {
  const longTitle = "Every bus, tram, and ferry timetable ".repeat(3).trim();
  await openTab(metacog, longTitle);
  await expect
    .poll(async () => (await drawnTitles(metacog)).at(0))
    .toMatch(/^Every bus.*…$/);
  await metacog.bringToFront();

  await metacog.keyboard.press("Tab");

  await expect.poll(() => drawnTitles(metacog)).toContain(longTitle);
});

test("moving from a node to empty space removes the glow and the hand cursor", async ({
  metacog,
}) => {
  await openTab(metacog, "Bike repair");
  await expect.poll(() => drawnTitles(metacog)).toEqual(["Bike repair"]);
  const canvas = metacog.locator("canvas");
  const node = await firstCircle(metacog);

  await metacog.mouse.move(node.x, node.y);
  await expect.poll(() => drawnNodeCount(metacog)).toBe(2);
  await expect(canvas).toHaveCSS("cursor", "pointer");
  await metacog.mouse.move(2, 2);

  await expect.poll(() => drawnNodeCount(metacog)).toBe(1);
  await expect(canvas).toHaveCSS("cursor", "default");
});

test("moving the pointer within a node doesn't redraw the graph", async ({
  metacog,
}) => {
  await openTab(metacog, "Bike repair");
  await expect.poll(() => drawnTitles(metacog)).toEqual(["Bike repair"]);
  const node = await firstCircle(metacog);
  await metacog.mouse.move(node.x, node.y);
  await expect.poll(() => drawnNodeCount(metacog)).toBe(2);
  await metacog.evaluate(() => {
    globalThis.latestDrawing = undefined;
    addEventListener(
      "pointermove",
      () => {
        document.body.dataset.pointerMoved = "yes";
      },
      { once: true },
    );
  });

  await metacog.mouse.move(node.x + 2, node.y);

  await expect(metacog.locator("body")).toHaveAttribute(
    "data-pointer-moved",
    "yes",
  );
  await waitForFrames(metacog);
  expect(await metacog.evaluate(() => globalThis.latestDrawing)).toBe(
    undefined,
  );
});

test("the pointer leaving the graph removes the glow", async ({ metacog }) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  const circle = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles[0],
  );
  if (!circle) throw new Error("The node wasn't drawn");

  await metacog.mouse.move(circle.x, circle.y);
  await expect.poll(() => drawnNodeCount(metacog)).toBe(6);
  await metacog.mouse.move(-10, -10);

  await expect.poll(() => drawnNodeCount(metacog)).toBe(5);
});

test("making the window smaller keeps every node inside the graph", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  const smaller = { width: 420, height: 260 };

  await metacog.setViewportSize(smaller);

  await expect
    .poll(() =>
      metacog.evaluate(
        ({ width, height }) =>
          globalThis.latestDrawing?.circles.filter(
            ({ x, y }) => x > 0 && x < width && y > 0 && y < height,
          ).length,
        smaller,
      ),
    )
    .toBe(5);
  expect(
    await metacog.evaluate(() => {
      const canvas = document.querySelector("canvas");
      return canvas && canvas.width / devicePixelRatio;
    }),
  ).toBeCloseTo(smaller.width, 0);
});

test("a node with no room for its title is drawn without one", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);

  await metacog.setViewportSize({ width: 40, height: 300 });

  await expect.poll(() => drawnTitles(metacog)).toEqual([]);
  expect(await drawnNodeCount(metacog)).toBe(5);
});

test("a tab Chrome reports with no title or address still gets a node", async ({
  metacog,
}) => {
  await metacog.evaluate(async () => {
    const [tab] = await chrome.tabs.query({});
    chrome.tabs.query = () => Promise.resolve([{ ...tab, title: "", url: "" }]);
    await chrome.tabs.create({ active: false });
  });

  await expect.poll(() => drawnTitles(metacog)).toEqual(["Untitled tab"]);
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

test("each arrow key moves focus in its own direction", async ({ metacog }) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  await metacog.bringToFront();
  const drawn = await metacog.evaluate(
    () => globalThis.latestDrawing?.titles ?? [],
  );
  const row = ({ y }: { y: number }) => Math.floor(y / 40);
  const ordered = drawn.sort((a, b) => row(a) - row(b) || a.x - b.x);
  const focusAfter = async (from: number, key: string) => {
    await metacog.locator("button", { hasText: ordered[from].text }).focus();
    await metacog.keyboard.press(key);
    const title = await focusedTitle(metacog);
    return ordered.findIndex(({ text }) => text === title);
  };

  expect(await focusAfter(1, "ArrowRight")).toBe(2);
  expect(await focusAfter(1, "ArrowLeft")).toBe(0);
  const middle = ordered.findIndex(
    (node) => row(node) > row(ordered[0]) && row(node) < row(ordered[4]),
  );
  expect(middle).toBeGreaterThan(0);
  const below = await focusAfter(middle, "ArrowDown");
  const above = await focusAfter(middle, "ArrowUp");
  expect(row(ordered[below])).toBeGreaterThan(row(ordered[middle]));
  expect(row(ordered[above])).toBeLessThan(row(ordered[middle]));
});

test("the ring disappears when focus leaves the graph", async ({ metacog }) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  await expect.poll(() => ringIsOnFocusedNode(metacog)).toBe(true);

  await metacog.locator("button:focus").blur();

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.circles.every(({ filled }) => filled),
      ),
    )
    .toBe(true);
});

test("the ring is hidden while the window isn't focused", async ({
  metacog,
}) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  await expect.poll(() => ringIsOnFocusedNode(metacog)).toBe(true);

  await metacog.evaluate(() => {
    document.hasFocus = () => false;
    dispatchEvent(new Event("resize"));
  });

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.circles.map(({ filled }) => filled),
      ),
    )
    .toEqual(allTitles.map(() => true));
  expect(allTitles).toContain(await focusedTitle(metacog));
});

test("the Tab key's stop follows the focused node", async ({ metacog }) => {
  await openFiveTabs(metacog);
  await expect.poll(() => drawnTitles(metacog)).toEqual(allTitles);
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  const first = await focusedTitle(metacog);

  await metacog.keyboard.press("ArrowRight");

  const second = await focusedTitle(metacog);
  expect(second).not.toBe(first);
  expect(
    await metacog.locator('button[tabindex="0"]').allTextContents(),
  ).toEqual([second]);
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
  const buttons = await metacog.locator("button").allTextContents();
  expect(buttons.sort()).toEqual(left);
  expect(left).toContain(await focusedTitle(metacog));
  await expect.poll(() => ringIsOnFocusedNode(metacog)).toBe(true);
});

async function openTab(page: Page, title: string): Promise<void> {
  await page.evaluate(
    (url) => chrome.tabs.create({ url, active: false }),
    pageTitled(title),
  );
}

async function firstCircle(page: Page): Promise<{ x: number; y: number }> {
  const circle = await page.evaluate(
    () => globalThis.latestDrawing?.circles[0],
  );
  if (!circle) throw new Error("The node wasn't drawn");
  return circle;
}

async function waitForFrames(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let frame = 0; frame < 3; frame += 1) {
      await new Promise(requestAnimationFrame);
    }
  });
}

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
