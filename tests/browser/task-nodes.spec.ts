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

test("each task is drawn once, joined to its own tabs, as tabs open and close", async ({
  metacog,
}) => {
  using site = await startMadeUpSite();
  for (const url of [
    site.pageTitled(trains, "rail.localhost"),
    site.pageTitled(sleeper, "tickets.localhost"),
    site.pageTitled(honey, "garden.localhost"),
    site.pageTitled(hives, "shop.localhost"),
  ]) {
    await metacog.evaluate(
      (url) => chrome.tabs.create({ url, active: false }),
      url,
    );
    await expect.poll(() => titlesInTasks(metacog)).toContain(titleAt(url));
  }

  await expect
    .poll(() => drawnTasks(metacog))
    .toEqual([
      { name: expect.stringMatching(/Vienna/), tabs: [trains, sleeper] },
      { name: expect.stringMatching(/honey/), tabs: [honey, hives] },
    ]);

  await metacog.evaluate(async (title) => {
    const [{ id }] = await chrome.tabs.query({ title });
    if (id !== undefined) await chrome.tabs.remove(id);
  }, sleeper);

  await expect
    .poll(() => drawnTasks(metacog))
    .toEqual([
      { name: expect.stringMatching(/Vienna/), tabs: [trains] },
      { name: expect.stringMatching(/honey/), tabs: [honey, hives] },
    ]);
});

test.describe("with the model file missing", () => {
  test.use({ missingFile: ".onnx" });

  test("saved tasks with open tabs are drawn, and a task with only kept pages isn't", async ({
    metacog,
  }) => {
    await saveKeptTasks(metacog, {
      Holiday: ["Trains", "Hotels"],
      Repairs: ["Bikes"],
      "Put away": ["Old notes"],
    });
    await openTabs(metacog, {
      thisWindow: ["Trains", "Bikes"],
      otherWindow: ["Hotels"],
    });
    const holidayAndRepairs = [
      { name: "Holiday", tabs: ["Trains", "Hotels"] },
      { name: "Repairs", tabs: ["Bikes"] },
    ];
    await expect.poll(() => drawnTasks(metacog)).toEqual(holidayAndRepairs);

    await metacog.reload();

    await expect.poll(() => drawnTasks(metacog)).toEqual(holidayAndRepairs);
  });
});

function titleAt(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

async function titlesInTasks(page: Page): Promise<(string | undefined)[]> {
  return (await drawnTasks(page)).flatMap(({ tabs }) => tabs);
}

async function drawnTasks(
  page: Page,
): Promise<{ name: string; tabs: string[] }[]> {
  return page.evaluate(() => {
    const drawing = globalThis.latestDrawing;
    if (!drawing) return [];
    const { circles, titles, taskCircles, taskNames, lines } = drawing;
    type Point = { x: number; y: number };
    const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
    const titleOf = (point: Point) =>
      titles[circles.findIndex((circle) => isAt(circle, point))]?.text;
    return taskCircles.map((task, index) => ({
      name: taskNames[index]?.text,
      tabs: lines
        .filter(({ from }) => isAt(from, task))
        .map(({ to }) => titleOf(to)),
    }));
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
