import type { Page } from "@playwright/test";
import { expect, openTabs, pageTitled, test } from "../extension.ts";

test("a task renamed with the mouse keeps its name after the browser restarts", async ({
  profile,
}) => {
  const context = await profile.launchBrowser();
  const [metacog] = context.pages();
  await metacog.goto("chrome://newtab");
  await openSavedTasks(metacog);
  await clickTask(metacog, "Holiday", "circle");
  await expect.poll(() => taskNames(metacog)).toEqual(["Holiday"]);

  await clickTask(metacog, "Holiday", "name");
  await expect(nameBox(metacog)).toBeFocused();
  await expect(nameBox(metacog)).toHaveValue("Holiday");
  await metacog.keyboard.type("Trip to Oslo");
  await metacog.mouse.click(2, 2);

  await expect.poll(() => savedNames(metacog)).toContain("Trip to Oslo");
  await expect
    .poll(() => taskNames(metacog))
    .toEqual(["Trip to Oslo", "Repairs"]);

  await context.close();
  const restarted = await profile.launchBrowser("--restore-last-session");
  const graph = await restarted.newPage();
  await graph.goto("chrome://newtab");

  await expect
    .poll(() => taskNames(graph))
    .toEqual(expect.arrayContaining(["Trip to Oslo", "Repairs"]));
});

test("with the keyboard alone, a task gets a name containing HTML, which is shown as text", async ({
  metacog,
}) => {
  const name = '<img src="x" onerror="document.title = 1"> & <b>Oslo</b>';
  const focused = metacog.locator("button:focus");
  await openSavedTasks(metacog);
  await focusTask(metacog, "Holiday");

  await metacog.keyboard.press("F2");
  await expect(nameBox(metacog)).toBeFocused();
  await metacog.keyboard.type(name);
  await metacog.keyboard.press("Enter");

  await expect(nameBox(metacog)).toBeHidden();
  await expect(focused).toHaveText(name);
  await expect.poll(() => savedNames(metacog)).toContain(name);
  await expect(metacog.locator("img, b")).toHaveCount(0);
  await expect.poll(() => taskNames(metacog)).toContain(name);
});

test("Esc cancels, an empty name changes nothing, and the open task stays open", async ({
  metacog,
}) => {
  await openSavedTasks(metacog);
  await focusTask(metacog, "Holiday");
  await metacog.keyboard.press("Enter");
  await expect.poll(() => taskNames(metacog)).toEqual(["Holiday"]);

  for (const [typed, key] of [
    ["Trip to Oslo", "Escape"],
    [" ", "Enter"],
  ]) {
    await metacog.keyboard.press("F2");
    await expect(nameBox(metacog)).toHaveValue("Holiday");
    await metacog.keyboard.type(typed);
    await metacog.keyboard.press(key);
    await expect(nameBox(metacog)).toBeHidden();
    await expect(metacog.locator("button:focus")).toHaveText("Holiday");
  }

  await metacog.keyboard.press("F2");
  await metacog.keyboard.type("Rome");
  await metacog.keyboard.press("Enter");
  await expect.poll(() => savedNames(metacog)).toEqual(["Rome", "Repairs"]);
  await expect.poll(() => taskNames(metacog)).toEqual(["Rome"]);
});

test("while a name is typed, the box stays on its task, and goes away with the task's last tab", async ({
  metacog,
}) => {
  await openSavedTasks(metacog);
  await focusTask(metacog, "Repairs");
  await metacog.keyboard.press("F2");
  await metacog.keyboard.type("Fix the bi");

  await openTabs(metacog, { thisWindow: ["Hotels"] });
  await metacog.keyboard.type("ke");

  await expect(nameBox(metacog)).toHaveValue("Fix the bike");
  await expect.poll(() => isBoxOnTask(metacog, "Repairs")).toBe(true);

  await metacog.evaluate(async () => {
    const [{ id }] = await chrome.tabs.query({ title: "Bikes" });
    if (id !== undefined) await chrome.tabs.remove(id);
  });

  await expect(nameBox(metacog)).toBeHidden();
  expect(await savedNames(metacog)).not.toContain("Fix the bike");
});

function nameBox(page: Page) {
  return page.getByRole("textbox", { name: "Task name" });
}

async function openSavedTasks(page: Page): Promise<void> {
  const tasks = { Holiday: ["Trains"], Repairs: ["Bikes"] };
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
  await openTabs(page, { thisWindow: ["Trains", "Bikes"] });
  await expect.poll(() => taskNames(page)).toEqual(["Holiday", "Repairs"]);
}

async function focusTask(page: Page, name: string): Promise<void> {
  const focused = page.locator("button:focus");
  await page.keyboard.press("Tab");
  while ((await focused.textContent()) !== name) {
    await page.keyboard.press("ArrowRight");
  }
}

async function clickTask(
  page: Page,
  name: string,
  part: "circle" | "name",
): Promise<void> {
  const place = await page.evaluate(
    ({ name, part }) => {
      const { taskNames = [], taskCircles = [] } =
        globalThis.latestDrawing ?? {};
      const index = taskNames.findIndex(({ text }) => text === name);
      const { x, y } = (part === "name" ? taskNames : taskCircles)[index];
      return { x: part === "name" ? x + 5 : x, y };
    },
    { name, part },
  );
  await page.mouse.click(place.x, place.y);
}

async function isBoxOnTask(page: Page, name: string): Promise<boolean> {
  const box = await nameBox(page).boundingBox();
  const task = await page.evaluate(
    (name) =>
      globalThis.latestDrawing?.taskNames.find(({ text }) => text === name),
    name,
  );
  if (!box || !task) return false;
  const isSameRow = Math.abs(box.y + box.height / 2 - task.y) < 2;
  return isSameRow && Math.abs(box.x - task.x) < 2;
}

async function taskNames(page: Page): Promise<string[]> {
  return page.evaluate(
    () => globalThis.latestDrawing?.taskNames.map(({ text }) => text) ?? [],
  );
}

async function savedNames(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const { tasks: saved } = await chrome.storage.local.get<{
      tasks: { tasks: { name: string }[] };
    }>("tasks");
    return saved.tasks.map(({ name }) => name);
  });
}
