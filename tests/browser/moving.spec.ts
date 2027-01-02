import type { Page } from "@playwright/test";
import { expect, openTabs, pageTitled, test } from "../extension.ts";

for (const { hands, openMenu, choose, open } of [
  {
    hands: "the mouse",
    openMenu: async (page: Page, title: string) => {
      const { x, y } = await placeOf(page, title);
      await page.mouse.click(x, y, { button: "right" });
    },
    choose: async (page: Page, item: string) => {
      const box = await page
        .getByRole("menuitem", { name: item, exact: true })
        .boundingBox();
      if (!box) throw new Error(`The menu has no ${item}`);
      await page.mouse.click(box.x + 20, box.y + 10);
    },
    open: async (page: Page, task: string) => {
      const { x, y } = await placeOf(page, task);
      await page.mouse.click(x, y);
    },
  },
  {
    hands: "the keyboard",
    openMenu: async (page: Page, title: string) => {
      await focusNode(page, title);
      await page.keyboard.press("Shift+F10");
    },
    choose: async (page: Page, item: string) => {
      const focused = page.locator("[role=menuitem]:focus");
      while ((await focused.textContent()) !== item) {
        await page.keyboard.press("ArrowDown");
      }
      await page.keyboard.press("Enter");
    },
    open: async (page: Page, task: string) => {
      await focusNode(page, task);
      await page.keyboard.press("Enter");
    },
  },
]) {
  test(`with ${hands} alone, a moved tab and two joined tasks stay that way after the browser restarts`, async ({
    profile,
  }) => {
    const context = await profile.launchBrowser();
    const [metacog] = context.pages();
    await metacog.goto("chrome://newtab");
    await openSavedTasks(metacog);

    await openMenu(metacog, "Repairs");
    await choose(metacog, "Garden");
    await expect
      .poll(() => drawnTasks(metacog))
      .toEqual(["Holiday", "Repairs"]);

    await open(metacog, "Holiday");
    await expect
      .poll(() => drawnTabs(metacog))
      .toEqual(["Hotels", "Notes", "Trains"]);
    await openMenu(metacog, "Hotels");
    await choose(metacog, "New task");
    await expect.poll(() => drawnTabs(metacog)).toEqual(["Notes", "Trains"]);
    await openMenu(metacog, "Notes");
    await choose(metacog, "Repairs");
    await expect.poll(() => drawnTabs(metacog)).toEqual(["Trains"]);

    const asLeft = {
      Holiday: ["Trains"],
      Hotels: ["Hotels"],
      Repairs: ["Bees", "Bikes", "Notes"],
    };
    await expect.poll(() => openTabsInTasks(metacog)).toEqual(asLeft);

    await context.close();
    const restarted = await profile.launchBrowser("--restore-last-session");
    const graph = await restarted.newPage();
    await graph.goto("chrome://newtab");

    await expect
      .poll(() => openTabsInTasks(graph))
      .toEqual({ ...asLeft, "about:blank": ["about:blank"] });
  });
}

test("moving a task's last tab removes the empty task and returns to the overview", async ({
  metacog,
}) => {
  await openSavedTasks(metacog);
  await focusNode(metacog, "Garden");
  await metacog.keyboard.press("Enter");
  await expect.poll(() => drawnTabs(metacog)).toEqual(["Bees"]);

  await focusNode(metacog, "Bees");
  await metacog.keyboard.press("Shift+F10");
  await expect(metacog.getByRole("menuitem")).toHaveText([
    "Holiday",
    "Repairs",
  ]);
  await metacog.keyboard.type("r");
  await metacog.keyboard.press("Enter");

  await expect.poll(() => drawnTasks(metacog)).toEqual(["Holiday", "Repairs"]);
  await expect(metacog.locator("button:focus")).toHaveCount(1);
});

test("Esc or a click outside closes only the menu, and the open task stays open", async ({
  metacog,
}) => {
  await openSavedTasks(metacog);
  await focusNode(metacog, "Holiday");
  await metacog.keyboard.press("Enter");
  await expect.poll(() => drawnTasks(metacog)).toEqual(["Holiday"]);
  const menu = metacog.getByRole("menu");

  await metacog.keyboard.press("Shift+F10");
  await expect(menu).toBeVisible();
  await metacog.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(metacog.locator("button:focus")).toHaveText("Holiday");

  await metacog.keyboard.press("Shift+F10");
  await expect(menu).toBeVisible();
  await metacog.mouse.click(2, 2);
  await expect(menu).toBeHidden();
  expect(await drawnTasks(metacog)).toEqual(["Holiday"]);
});

test("with one task and one tab, the menu says that there's nothing to choose, and Esc closes it", async ({
  metacog,
}) => {
  await openTabs(metacog, { thisWindow: ["Bikes"] });
  await expect.poll(() => drawnTasks(metacog)).toEqual(["Bikes"]);

  await focusNode(metacog, "Bikes");
  await metacog.keyboard.press("Shift+F10");

  const text = metacog.getByText("There are no other tasks to join with");
  await expect(text).toBeVisible();
  await metacog.keyboard.press("Escape");
  await expect(text).toBeHidden();
});

async function openSavedTasks(page: Page): Promise<void> {
  const tasks = {
    Holiday: ["Trains", "Hotels", "Notes"],
    Repairs: ["Bikes"],
    Garden: ["Bees"],
  };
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
  await openTabs(page, { thisWindow: Object.values(tasks).flat() });
  await expect
    .poll(() => drawnTasks(page))
    .toEqual(["Garden", "Holiday", "Repairs"]);
  await expect.poll(() => drawnTabs(page)).toEqual([]);
}

async function focusNode(page: Page, title: string): Promise<void> {
  const focused = page.locator("button:focus");
  if ((await focused.count()) === 0) await page.keyboard.press("Tab");
  for (const key of ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"]) {
    for (let step = 0; step < 6; step += 1) {
      if ((await focused.textContent()) === title) return;
      await page.keyboard.press(key);
    }
  }
  await expect(focused).toHaveText(title);
}

async function placeOf(page: Page, title: string) {
  const place = await page.evaluate((title) => {
    const {
      titles = [],
      circles = [],
      taskNames = [],
      taskCircles = [],
    } = globalThis.latestDrawing ?? {};
    const tab = titles.findIndex(({ text }) => text === title);
    const task = taskNames.findIndex(({ text }) => text === title);
    return tab === -1 ? taskCircles[task] : circles[tab];
  }, title);
  return { x: place.x, y: place.y };
}

async function drawnTasks(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      globalThis.latestDrawing?.taskNames.map(({ text }) => text).toSorted() ??
      [],
  );
}

async function drawnTabs(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      globalThis.latestDrawing?.titles.map(({ text }) => text).toSorted() ?? [],
  );
}

async function openTabsInTasks(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(async () => {
    type Page = { title: string; state: string };
    const { tasks: saved } = await chrome.storage.local.get<{
      tasks: { tasks: { name: string; pages: Page[] }[] };
    }>("tasks");
    return Object.fromEntries(
      saved.tasks.map(({ name, pages }) => [
        name,
        pages
          .filter(({ state }) => state === "open")
          .map(({ title }) => title)
          .toSorted(),
      ]),
    );
  });
}
