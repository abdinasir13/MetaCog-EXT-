import type { Page } from "@playwright/test";
import {
  expect,
  openTabs,
  pageTitled,
  startMadeUpSite,
  test,
} from "../extension.ts";

const trains = "Night trains to Vienna";
const sleeper = "Sleeper train tickets to Vienna";
const honey = "How bees make honey";
const hives = "Beehives and honey bees for beginners";

test("each task is drawn once, and opens to show its own tabs, as tabs open and close", async ({
  metacog,
}) => {
  using site = await startMadeUpSite();
  for (const [index, url] of [
    site.pageTitled(trains, "rail.localhost"),
    site.pageTitled(sleeper, "tickets.localhost"),
    site.pageTitled(honey, "garden.localhost"),
    site.pageTitled(hives, "shop.localhost"),
  ].entries()) {
    await metacog.evaluate(
      (url) => chrome.tabs.create({ url, active: false }),
      url,
    );
    await expect.poll(() => countTabsInTasks(metacog)).toBe(index + 1);
  }

  await expect
    .poll(() => overview(metacog))
    .toEqual({
      tasks: [
        { name: expect.stringMatching(/Vienna/), tabCount: "2" },
        { name: expect.stringMatching(/honey/), tabCount: "2" },
      ],
      tabs: [],
    });
  expect(await tabsInEachTask(metacog)).toEqual([
    [trains, sleeper],
    [honey, hives],
  ]);

  await metacog.evaluate(async (title) => {
    const [{ id }] = await chrome.tabs.query({ title });
    if (id !== undefined) await chrome.tabs.remove(id);
  }, sleeper);

  await expect
    .poll(() => overview(metacog))
    .toEqual({
      tasks: [
        { name: expect.stringMatching(/Vienna/), tabCount: "1" },
        { name: expect.stringMatching(/honey/), tabCount: "2" },
      ],
      tabs: [],
    });
  expect(await tabsInEachTask(metacog)).toEqual([[trains], [honey, hives]]);
});

test.describe("with saved tasks and the model file missing", () => {
  test.use({ missingFile: ".onnx" });

  test.beforeEach(async ({ metacog }) => {
    await saveKeptTasks(metacog, {
      Holiday: ["Trains", "Hotels"],
      Repairs: ["Bikes"],
      "Put away": ["Old notes"],
    });
    await openTabs(metacog, {
      thisWindow: ["Trains", "Bikes"],
      otherWindow: ["Hotels"],
    });
    await expect.poll(() => countTabsInTasks(metacog)).toBe(3);
    await metacog.bringToFront();
  });

  test("saved tasks with open tabs are drawn, and a task with only kept pages isn't", async ({
    metacog,
  }) => {
    const holidayAndRepairs = {
      tasks: [
        { name: "Holiday", tabCount: "2" },
        { name: "Repairs", tabCount: "1" },
      ],
      tabs: [],
    };
    await expect.poll(() => overview(metacog)).toEqual(holidayAndRepairs);
    expect(await tabsInEachTask(metacog)).toEqual([
      ["Trains", "Hotels"],
      ["Bikes"],
    ]);

    await metacog.reload();

    await expect.poll(() => overview(metacog)).toEqual(holidayAndRepairs);
    expect(await tabsInEachTask(metacog)).toEqual([
      ["Trains", "Hotels"],
      ["Bikes"],
    ]);
  });

  test("with the mouse, a task opens, its tab can be selected, and three ways lead back", async ({
    metacog,
  }) => {
    const waysBack = [
      () => metacog.keyboard.press("Escape"),
      () => metacog.mouse.click(2, 2),
      async () => {
        const [task] = await metacog.evaluate(
          () => globalThis.latestDrawing?.taskCircles ?? [],
        );
        await metacog.mouse.click(task.x, task.y);
      },
    ];
    for (const goBack of waysBack) {
      await clickTask(metacog, "Holiday");
      await expect.poll(() => tabTitles(metacog)).toEqual(["Trains", "Hotels"]);

      await goBack();

      await expect
        .poll(() => overview(metacog))
        .toMatchObject({
          tasks: [{ name: "Holiday" }, { name: "Repairs" }],
          tabs: [],
        });
    }

    await clickTask(metacog, "Holiday");
    await expect.poll(() => tabTitles(metacog)).toEqual(["Trains", "Hotels"]);
    const [trains] = await metacog.evaluate(
      () => globalThis.latestDrawing?.titles ?? [],
    );
    await metacog.mouse.click(trains.x + 5, trains.y);

    await expect.poll(() => activeTitle(metacog)).toBe("Trains");
  });

  test("with the keyboard alone, a task opens, Esc returns to it, and its tab can be selected", async ({
    metacog,
  }) => {
    const focused = metacog.locator("button:focus");
    await metacog.keyboard.press("Tab");
    while ((await focused.textContent()) !== "Holiday") {
      await metacog.keyboard.press("ArrowRight");
    }
    await expect(focused).toHaveAccessibleDescription("2 open tabs");

    await metacog.keyboard.press("Enter");
    await expect.poll(() => tabTitles(metacog)).toEqual(["Trains", "Hotels"]);
    await expect(focused).toHaveText("Holiday");
    await expect.poll(() => isRingAroundTask(metacog, "Holiday")).toBe(true);
    await metacog.keyboard.press("ArrowRight");
    await expect(focused).toHaveText(/Trains|Hotels/);

    await metacog.keyboard.press("Escape");
    await expect.poll(() => tabTitles(metacog)).toEqual([]);
    await expect(focused).toHaveText("Holiday");
    await expect.poll(() => isRingAroundTask(metacog, "Holiday")).toBe(true);

    await metacog.keyboard.press("Enter");
    while ((await focused.textContent()) !== "Hotels") {
      await metacog.keyboard.press("ArrowRight");
    }
    await metacog.keyboard.press("Enter");

    await expect.poll(() => activeTitle(metacog)).toBe("Hotels");
  });

  test("closing the open task's last tab returns to the overview", async ({
    metacog,
  }) => {
    await clickTask(metacog, "Repairs");
    await expect.poll(() => tabTitles(metacog)).toEqual(["Bikes"]);

    await metacog.evaluate(async () => {
      const [{ id }] = await chrome.tabs.query({ title: "Bikes" });
      if (id !== undefined) await chrome.tabs.remove(id);
    });

    await expect
      .poll(() => overview(metacog))
      .toEqual({ tasks: [{ name: "Holiday", tabCount: "2" }], tabs: [] });
  });
});

async function overview(page: Page) {
  return page.evaluate(() => {
    const {
      taskNames = [],
      tabCounts = [],
      titles = [],
    } = globalThis.latestDrawing ?? {};
    return {
      tasks: taskNames.map(({ text }, index) => ({
        name: text,
        tabCount: tabCounts[index]?.text,
      })),
      tabs: titles.map(({ text }) => text),
    };
  });
}

async function countTabsInTasks(page: Page): Promise<number> {
  const { tasks } = await overview(page);
  return tasks.reduce((sum, { tabCount }) => sum + Number(tabCount), 0);
}

async function tabTitles(page: Page): Promise<string[]> {
  return (await overview(page)).tabs;
}

async function tabsInEachTask(page: Page): Promise<string[][]> {
  const tabs: string[][] = [];
  for (const { name } of (await overview(page)).tasks) {
    await clickTask(page, name);
    await page.waitForFunction(() => globalThis.latestDrawing?.lines.length);
    tabs.push(await titlesJoinedToTheTask(page));
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => globalThis.latestDrawing?.lines.length === 0,
    );
  }
  return tabs;
}

async function titlesJoinedToTheTask(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const drawing = globalThis.latestDrawing;
    if (!drawing) return [];
    const { circles, titles, taskCircles, lines } = drawing;
    type Point = { x: number; y: number };
    const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
    return lines
      .filter(({ from }) => isAt(from, taskCircles[0]))
      .map(({ to }) => titles[circles.findIndex((it) => isAt(it, to))].text);
  });
}

async function clickTask(page: Page, name: string): Promise<void> {
  const task = await page.evaluate((name) => {
    const { taskNames = [], taskCircles = [] } = globalThis.latestDrawing ?? {};
    return taskCircles[taskNames.findIndex(({ text }) => text === name)];
  }, name);
  await page.mouse.click(task.x, task.y);
}

async function isRingAroundTask(page: Page, name: string): Promise<boolean> {
  return page.evaluate((name) => {
    const { taskNames = [], taskCircles = [] } = globalThis.latestDrawing ?? {};
    const task = taskCircles[taskNames.findIndex(({ text }) => text === name)];
    const rings = taskCircles.filter(({ filled }) => !filled);
    return rings.length === 1 && rings[0].x === task.x && rings[0].y === task.y;
  }, name);
}

async function activeTitle(page: Page): Promise<string | undefined> {
  return page.evaluate(async () => {
    const { id } = await chrome.windows.getLastFocused();
    const [tab] = await chrome.tabs.query({ windowId: id, active: true });
    return tab.title;
  });
}

async function saveKeptTasks(
  page: Page,
  tasks: Record<string, string[]>,
): Promise<void> {
  const saved = {
    version: 1,
    browserRunId: "an earlier run",
    tasks: Object.entries(tasks).map(([name, titles]) => ({
      id: name,
      name,
      pages: titles.map((title) => ({
        state: "kept",
        title,
        address: pageTitled(title),
      })),
    })),
  };
  await page.evaluate((tasks) => chrome.storage.local.set({ tasks }), saved);
}
