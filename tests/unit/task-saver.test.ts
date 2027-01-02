import { setImmediate as settle } from "node:timers/promises";
import { expect, test } from "vitest";
import type { ListedTab } from "../../src/domain/graph.ts";
import {
  openTabIds,
  type SavedPage,
  type SavedTask,
} from "../../src/domain/saved-tasks.ts";
import type { PageToRead } from "../../src/domain/page-text.ts";
import { createTaskSaver } from "../../src/task-saver.ts";

const graphPage = "chrome-extension://metacog/newtab.html";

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
    tabs: [tab(7, "Trains")],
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

test("a new tab is saved in a task before the model has compared it", async () => {
  const browser = madeUpBrowser({ tasks: [], tabs: [tab(7, "Trains")] });
  const saver = createTaskSaver({
    ...browser,
    comparePages: () => Promise.reject(new Error("No model")),
  });

  await expect(saver.update()).rejects.toThrow("No model");

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7]]);
});

test("tabs that were already open are put in tasks with the tabs they're like", async () => {
  const browser = madeUpBrowser({
    tasks: [],
    tabs: [tab(8, "Trains to Rome"), tab(7, "Trains"), tab(9, "Bees")],
  });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7, 8], [9]]);
});

test("300 tabs that were already open all get grouped, saving the progress along the way", async () => {
  const tabs = Array.from({ length: 300 }, (_, id) =>
    tab(id, `Topic${String(id % 12)} ${String(id)}`, {
      address: `https://duckduckgo.com/?q=${String(id)}`,
    }),
  );
  const browser = madeUpBrowser({ tasks: [], tabs });
  const saver = createTaskSaver(browser);

  await saver.update();

  const tasks = browser.saved.at(-1) ?? [];
  expect(tasks).toHaveLength(12);
  expect(tasks.flatMap(openTabIds).toSorted((a, b) => a - b)).toEqual(
    tabs.map(({ id }) => id),
  );
  expect(tasks.filter(({ waitsFor }) => waitsFor)).toEqual([]);
  expect(browser.saved.length).toBeGreaterThan(10);
});

test("with 11 tabs already open, the last one is grouped too", async () => {
  const tabs = Array.from({ length: 11 }, (_, id) =>
    tab(id, `Trains ${String(id)}`),
  );
  const browser = madeUpBrowser({ tasks: [], tabs });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([
    tabs.map(({ id }) => id),
  ]);
});

test("a tab that's still loading isn't compared with the others yet", async () => {
  const browser = madeUpBrowser({
    tasks: [],
    tabs: [tab(7, "Trains"), tab(8, "", { isLoading: true })],
  });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.compared).toEqual([["Trains"]]);
});

test("a title change is saved without comparing pages again, and the tab stays in its task", async () => {
  const trains = task([openPage(7, "Trains"), openPage(8, "Trains to Rome")]);
  const bees = { ...task([openPage(9, "Bees")]), id: "bees" };
  const browser = madeUpBrowser({
    tasks: [trains, bees],
    tabs: [tab(7, "Trains"), tab(8, "Bees in Rome"), tab(9, "Bees")],
  });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7, 8], [9]]);
  expect(browser.compared).toEqual([]);
});

test.each([graphPage, "chrome://newtab/"])(
  "a tab that goes to %s leaves its task, and gets no other",
  async (address) => {
    const browser = madeUpBrowser({
      tasks: [task([openPage(7, "Trains"), openPage(8, "Hotels")])],
      tabs: [tab(7, "New Tab", { address }), tab(8, "Hotels")],
    });
    const saver = createTaskSaver(browser);

    await saver.update();

    expect(browser.saved).toEqual([[task([openPage(8, "Hotels")])]]);
  },
);

test("a tab that Chrome no longer lists, but hasn't reported closed, doesn't stop others being grouped", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains"), openPage(8, "Trains to Oslo")])],
    tabs: [tab(8, "Trains to Oslo"), tab(9, "Trains to Rome")],
  });
  const saver = createTaskSaver(browser);

  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7, 8, 9]]);
});

test("a tab closed while it's being grouped leaves its task", async () => {
  const browser = madeUpBrowser({
    tasks: [],
    tabs: [tab(7, "Trains"), tab(8, "Trains to Rome")],
  });
  let closing: Promise<void> | undefined;
  const saver = createTaskSaver({
    ...browser,
    comparePages: (pages) => {
      closing ??= saver.removeTab(8, { how: "closed" });
      return browser.comparePages(pages);
    },
  });

  await saver.update();
  await closing;

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7]]);
});

test("a page typed in a tab is saved in the task it's like, and a followed link isn't", async () => {
  const trains = task([openPage(7, "Trains"), openPage(8, "Trains to Rome")]);
  const bees = { ...task([openPage(9, "Bees")]), id: "bees" };
  const tabs = [tab(7, "Hotels"), tab(8, "Bees in Oslo"), tab(9, "Bees")];
  const browser = madeUpBrowser({ tasks: [trains, bees], tabs });
  const saver = createTaskSaver(browser);

  await saver.addArrival({ how: "typed", tabId: 8 });

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7], [9, 8]]);
});

test("a typed page isn't grouped again at later changes", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains")])],
    tabs: [tab(7, "Bees")],
  });
  const saver = createTaskSaver(browser);
  await saver.addArrival({ how: "typed", tabId: 7 });
  const savesBefore = browser.saved.length;

  await saver.update();

  expect(browser.saved).toHaveLength(savesBefore);
});

test("a tab opened by a link is in the link's task even if the model can't load", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains")])],
    tabs: [tab(7, "Trains"), tab(8, "Bees")],
  });
  const saver = createTaskSaver({
    ...browser,
    comparePages: () => Promise.reject(new Error("No model")),
  });

  await expect(
    saver.addArrival({ how: "opened by link", tabId: 8, fromTabId: 7 }),
  ).rejects.toThrow("No model");

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7, 8]]);
});

test("a tab opened by a link stays in the link's task when the link's tab closes at once", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains"), openPage(9, "Trains to Rome")])],
    tabs: [tab(8, "Bees"), tab(9, "Trains to Rome")],
  });
  const saver = createTaskSaver(browser);

  const arriving = saver.addArrival({
    how: "opened by link",
    tabId: 8,
    fromTabId: 7,
  });
  await saver.removeTab(7, { how: "closed" });
  await arriving;

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[9, 8]]);
});

test("a tab opened by a link and then sent to a typed page is grouped by that page", async () => {
  const browser = madeUpBrowser({
    tasks: [
      task([openPage(7, "Trains")]),
      { ...task([openPage(9, "Bees")]), id: "bees" },
    ],
    tabs: [tab(7, "Trains"), tab(8, "Bees in Rome"), tab(9, "Bees")],
  });
  const saver = createTaskSaver(browser);

  await Promise.all([
    saver.addArrival({ how: "opened by link", tabId: 8, fromTabId: 7 }),
    saver.addArrival({ how: "typed", tabId: 8 }),
  ]);
  await settle();
  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7], [9, 8]]);
});

test("a link reported while its tab is being listed still puts the tab in the link's task", async () => {
  const browser = madeUpBrowser({
    tasks: [
      task([openPage(7, "Trains"), openPage(6, "Trains to Oslo")]),
      { ...task([openPage(9, "Bees")]), id: "bees" },
    ],
    tabs: [
      tab(6, "Trains to Oslo"),
      tab(7, "Trains"),
      tab(8, "Bees in Rome"),
      tab(9, "Bees"),
    ],
  });
  let arriving: Promise<void> | undefined;
  const saver = createTaskSaver({
    ...browser,
    listTabs: () => {
      arriving ??= saver.addArrival({
        how: "opened by link",
        tabId: 8,
        fromTabId: 7,
      });
      return browser.listTabs();
    },
  });

  await saver.update();
  await arriving;

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7, 6, 8], [9]]);
});

test("a typed page is grouped at the next change when saving failed", async () => {
  const browser = madeUpBrowser({
    tasks: [task([openPage(7, "Trains"), openPage(8, "Trains to Rome")])],
    tabs: [tab(7, "Trains"), tab(8, "Bees")],
  });
  let isFull = true;
  const saver = createTaskSaver({
    ...browser,
    saveTasks: (tasks) =>
      isFull ? Promise.reject(new Error("Full")) : browser.saveTasks(tasks),
  });

  await expect(saver.addArrival({ how: "typed", tabId: 8 })).rejects.toThrow(
    "Full",
  );
  isFull = false;
  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7], [8]]);
});

test("whether tabs can be grouped is saved when the model fails, and again once it works", async () => {
  const browser = madeUpBrowser({ tasks: [], tabs: [tab(7, "Trains")] });
  let isBroken = true;
  const saver = createTaskSaver({
    ...browser,
    comparePages: (pages) =>
      isBroken
        ? Promise.reject(new Error("No model"))
        : browser.comparePages(pages),
  });

  await expect(saver.update()).rejects.toThrow("No model");
  expect(browser.canGroup).toEqual([false]);
  isBroken = false;
  await saver.update();

  expect(browser.canGroup).toEqual([false, true]);
});

test("a new name is saved by the time the change is reported done", async () => {
  const trains = task([openPage(7, "Trains")]);
  const browser = madeUpBrowser({
    tasks: [trains],
    tabs: [tab(7, "Trains")],
  });
  const saver = createTaskSaver(browser);

  await saver.changeTask({ how: "renamed", taskId: "task", name: "Oslo" });

  expect(browser.saved).toEqual([
    [{ ...trains, name: "Oslo", namedBy: "user" }],
  ]);
});

test("a name typed while a tab is being grouped is kept, even if its task joins another", async () => {
  const browser = madeUpBrowser({
    tasks: [
      task([openPage(7, "Trains")]),
      { ...task([openPage(8, "Trains to Oslo")]), id: "newer" },
    ],
    tabs: [
      tab(7, "Trains"),
      tab(8, "Trains to Oslo"),
      tab(9, "Trains to Rome"),
    ],
  });
  let renaming: Promise<void> | undefined;
  const saver = createTaskSaver({
    ...browser,
    comparePages: (pages) => {
      renaming ??= saver.changeTask({
        how: "renamed",
        taskId: "newer",
        name: "Holiday",
      });
      return browser.comparePages(pages);
    },
  });

  await saver.update();
  await renaming;

  expect(browser.saved.at(-1)).toMatchObject([
    { id: "task", name: "Holiday", namedBy: "user" },
  ]);
  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7, 8, 9]]);
});

test("a tab moved while it's being grouped stays where it was put", async () => {
  const browser = madeUpBrowser({
    tasks: [
      task([openPage(7, "Trains")]),
      { ...task([openPage(8, "Bees")]), id: "bees", name: "Bees" },
    ],
    tabs: [tab(7, "Trains"), tab(8, "Bees"), tab(9, "Trains to Rome")],
  });
  let moving: Promise<void> | undefined;
  const saver = createTaskSaver({
    ...browser,
    comparePages: (pages) => {
      moving ??= saver.changeTask({
        how: "moved",
        tabId: 9,
        to: { taskOfTab: 8 },
      });
      return browser.comparePages(pages);
    },
  });

  await saver.update();
  await moving;
  await saver.update();

  expect(browser.saved.at(-1)?.map(openTabIds)).toEqual([[7], [8, 9]]);
});

function madeUpBrowser({
  tasks,
  tabs,
}: {
  tasks: readonly SavedTask[];
  tabs: ListedTab[];
}) {
  const saved: (readonly SavedTask[])[] = [];
  const compared: string[][] = [];
  const canGroup: boolean[] = [];
  let tasksStarted = 0;
  return {
    saved,
    compared,
    canGroup,
    loadTasks: async () => {
      await settle();
      return [...(saved.at(-1) ?? tasks)];
    },
    saveTasks: async (changed: readonly SavedTask[]) => {
      await settle();
      saved.push(changed);
    },
    saveCanGroup: async (can: boolean) => {
      await settle();
      canGroup.push(can);
    },
    listTabs: async () => {
      await settle();
      return tabs;
    },
    graphPage,
    newTaskId: () => `new task ${String((tasksStarted += 1))}`,
    comparePages: async (pages: readonly PageToRead[]) => {
      await settle();
      compared.push(pages.map(({ title }) => title));
      return (page: number, otherPage: number) =>
        topicOf(pages[page]) === topicOf(pages[otherPage]) ? 1 : 0;
    },
    closeEnough: 0.5,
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

function tab(
  id: number,
  title: string,
  fields: Partial<ListedTab> = {},
): ListedTab {
  const address = "https://made-up.example/";
  return { id, title, address, isLoading: false, ...fields };
}

function topicOf({ title }: PageToRead): string {
  return title.split(" ")[0];
}
