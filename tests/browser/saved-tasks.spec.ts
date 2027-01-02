import type { Page } from "@playwright/test";
import { expect, openTabs, pageTitled, test } from "../extension.ts";

test("after the browser restarts, reopened tabs in two windows return to their tasks", async ({
  profile,
}) => {
  const context = await profile.launchBrowser();
  const [metacog] = context.pages();
  await metacog.goto("chrome://newtab");
  await saveTasks(metacog, {
    Holiday: ["Trains", "Hotels", "Notes"],
    Repairs: ["Bikes", "Notes"],
  });
  await openTabs(metacog, {
    thisWindow: ["Trains", "Bikes", "Notes"],
    otherWindow: ["Hotels", "Notes", "Recipes"],
  });
  const everyTabInItsTask = {
    Holiday: ["open: Trains", "open: Hotels", "open: Notes"],
    Repairs: ["open: Bikes", "open: Notes"],
  };
  await expect.poll(() => readTasks(metacog)).toEqual(everyTabInItsTask);
  const idsBefore = await tabIds(metacog);

  await context.close();
  const restarted = await profile.launchBrowser("--restore-last-session");

  const graph = await restarted.newPage();
  await graph.goto("chrome://newtab");
  await expect.poll(() => readTasks(graph)).toEqual(everyTabInItsTask);
  const idsAfter = await tabIds(graph);
  expect(idsAfter.filter((id) => idsBefore.includes(id))).toEqual([]);
});

test("after Chrome stops the background code, a closed tab still leaves its task", async ({
  context,
  metacog,
}) => {
  await saveTasks(metacog, { Holiday: ["Trains", "Hotels"] });
  await openTabs(metacog, { thisWindow: ["Trains", "Hotels"] });
  await expect
    .poll(() => readTasks(metacog))
    .toEqual({ Holiday: ["open: Trains", "open: Hotels"] });
  const devTools = await context.newCDPSession(metacog);
  const stopped = new Promise<void>((resolve) => {
    devTools.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
      if (versions.some((it) => it.runningStatus === "stopped")) resolve();
    });
  });
  await devTools.send("ServiceWorker.enable");
  await devTools.send("ServiceWorker.stopAllWorkers");
  await stopped;

  await metacog.evaluate(async () => {
    const [{ id }] = await chrome.tabs.query({ title: "Trains" });
    if (id !== undefined) await chrome.tabs.remove(id);
  });

  await expect
    .poll(() => readTasks(metacog))
    .toEqual({ Holiday: ["open: Hotels"] });
});

test("closing a task's last tab removes the task, and closing a window keeps its tasks", async ({
  metacog,
}) => {
  await saveTasks(metacog, {
    Holiday: ["Trains", "Hotels"],
    Repairs: ["Bikes"],
  });
  await openTabs(metacog, {
    thisWindow: ["Bikes"],
    otherWindow: ["Trains", "Hotels"],
  });
  await expect
    .poll(() => readTasks(metacog))
    .toEqual({
      Holiday: ["open: Trains", "open: Hotels"],
      Repairs: ["open: Bikes"],
    });

  await metacog.evaluate(async () => {
    const [{ id }] = await chrome.tabs.query({ title: "Bikes" });
    if (id !== undefined) await chrome.tabs.remove(id);
    const [{ windowId }] = await chrome.tabs.query({ title: "Trains" });
    await chrome.windows.remove(windowId);
  });

  await expect
    .poll(() => readTasks(metacog))
    .toEqual({ Holiday: ["kept: Trains", "kept: Hotels"] });
});

test("a tab that Chrome puts to sleep stays in its task", async ({
  metacog,
}) => {
  await saveTasks(metacog, { Holiday: ["Trains"] });
  await openTabs(metacog, { thisWindow: ["Trains"] });
  await expect
    .poll(() => readTasks(metacog))
    .toEqual({ Holiday: ["open: Trains"] });
  const [idBefore] = await tabIds(metacog);

  await metacog.evaluate((id) => chrome.tabs.discard(id), idBefore);

  await expect.poll(() => tabIds(metacog)).not.toContain(idBefore);
  await expect
    .poll(() => readTasks(metacog))
    .toEqual({ Holiday: ["open: Trains"] });
});

async function saveTasks(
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

async function readTasks(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(async () => {
    type Saved = {
      tasks: {
        name: string;
        pages: { state: string; title: string; tabId?: number }[];
      }[];
    };
    const { tasks: saved } = await chrome.storage.local.get<{ tasks: Saved }>(
      "tasks",
    );
    const tabs = await chrome.tabs.query({});
    const titleOf = (tabId: number | undefined) =>
      tabs.find(({ id }) => id === tabId)?.title ?? "a tab that's gone";
    return Object.fromEntries(
      saved.tasks.map(({ name, pages }) => [
        name,
        pages.map(({ state, title, tabId }) =>
          state === "open" ? `open: ${titleOf(tabId)}` : `${state}: ${title}`,
        ),
      ]),
    );
  });
}

async function tabIds(page: Page): Promise<number[]> {
  return page.evaluate(async (addressStart) => {
    const tabs = await chrome.tabs.query({});
    return tabs.flatMap(({ id, url }) =>
      id !== undefined && url?.startsWith(addressStart) ? [id] : [],
    );
  }, "data:");
}
