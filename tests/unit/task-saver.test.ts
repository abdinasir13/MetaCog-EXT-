import { setImmediate as settle } from "node:timers/promises";
import { expect, test } from "vitest";
import type { OpenTab } from "../../src/domain/graph.ts";
import type { SavedPage, SavedTask } from "../../src/domain/saved-tasks.ts";
import { createTaskSaver } from "../../src/task-saver.ts";

test("a changed title is saved in the tab's task", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains")])],
    tabs: [tab(7, "Night trains")],
  });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.saved).toEqual([[task([openPage(7, "Night trains")])]]);
});

test("nothing is saved when nothing changed", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains")])],
    tabs: [tab(7, "Trains"), tab(8, "Bikes")],
  });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.saved).toEqual([]);
});

test("a page stays kept when Chrome still lists the tabs of its closing window", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains")])],
    tabs: [tab(7, "Trains")],
  });
  const saver = createTaskSaver(browser);

  await saver.removeTab(7, { how: "window closed" });
  await saver.update();

  expect(browser.saved).toEqual([[task([keptPage("Trains")])]]);
});

test("a late change to a closed tab doesn't bring it back", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains"), openPage(8, "Hotels")])],
    tabs: [tab(7, "Night trains"), tab(8, "Hotels")],
  });
  const saver = createTaskSaver(browser);

  await saver.removeTab(7, { how: "closed" });
  await saver.removeTab(7, { how: "closed" });
  await saver.update();

  expect(browser.saved).toEqual([[task([openPage(8, "Hotels")])]]);
});

test("two tabs closed while tasks are being saved both leave their task", async () => {
  const browser = madeUpBrowser({
    tasks: [
      task([openPage(7, "Trains"), openPage(8, "Hotels"), openPage(9, "Maps")]),
    ],
    tabs: [tab(7, "Night trains"), tab(8, "Hotels"), tab(9, "Maps")],
  });
  const saver = createTaskSaver(browser);

  const updating = saver.update();
  await Promise.all([
    saver.removeTab(7, { how: "closed" }),
    saver.removeTab(8, { how: "closed" }),
  ]);
  await updating;

  expect(browser.saved.at(-1)).toEqual([task([openPage(9, "Maps")])]);
});

test("a tab closed when saving failed still leaves its task at the next change", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains"), openPage(8, "Hotels")])],
    tabs: [tab(8, "Hotels")],
  });
  let isFull = true;
  const saver = createTaskSaver({
    ...browser,
    saveTasks: (tasks) =>
      isFull ? Promise.reject(new Error("Full")) : browser.saveTasks(tasks),
  });

  await expect(saver.removeTab(7, { how: "closed" })).rejects.toThrow("Full");
  isFull = false;
  await saver.update();

  expect(browser.saved).toEqual([[task([openPage(8, "Hotels")])]]);
});

function madeUpBrowser({
  tasks,
  tabs,
}: {
  tasks: readonly SavedTask[];
  tabs: OpenTab[];
}) {
  const saved: (readonly SavedTask[])[] = [];
  return {
    saved,
    loadTasks: async () => {
      await settle();
      return [...(saved.at(-1) ?? tasks)];
    },
    saveTasks: async (changed: readonly SavedTask[]) => {
      await settle();
      saved.push(changed);
    },
    listTabs: async () => {
      await settle();
      return tabs;
    },
  };
}

function task(pages: SavedPage[]): SavedTask {
  return { id: "task", name: "", pages };
}

function openPage(tabId: number, title: string): SavedPage {
  return { state: "open", tabId, title, address: "https://made-up.example/" };
}

function keptPage(title: string): SavedPage {
  return { state: "kept", title, address: "https://made-up.example/" };
}

function tab(id: number, title: string): OpenTab {
  return { id, title, address: "https://made-up.example/" };
}
