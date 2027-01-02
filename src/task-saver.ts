import { tabsOnGraph, type ListedTab, type OpenTab } from "./domain/graph.ts";
import type { HowAlike } from "./domain/grouping.ts";
import {
  groupedTabs,
  groupTab,
  placeTabs,
  tabsReadyToGroup,
} from "./domain/live-grouping.ts";
import type { PageToRead } from "./domain/page-text.ts";
import {
  removeTabs,
  type GoneTab,
  type SavedTask,
} from "./domain/saved-tasks.ts";
import { changeTasks, type TaskChange } from "./domain/task-changes.ts";
import { oneAtATime } from "./scheduling.ts";

const tabsGroupedPerSave = 10;

export function createTaskSaver(browser: {
  loadTasks: () => Promise<SavedTask[]>;
  saveTasks: (tasks: readonly SavedTask[]) => Promise<void>;
  saveCanGroup: (canGroup: boolean) => Promise<void>;
  listTabs: () => Promise<ListedTab[]>;
  graphPage: string;
  newTaskId: () => string;
  comparePages: (pages: readonly PageToRead[]) => Promise<HowAlike>;
  closeEnough: number;
}) {
  const goneTabs = new Map<number, GoneTab>();
  const waitingChanges: { change: TaskChange; onSaved: () => void }[] = [];

  const update = oneAtATime(async () => {
    const saved = await browser.loadTasks();
    const listed = await browser.listTabs();
    const openTabs = listed.filter(({ id }) => !goneTabs.has(id));
    const tabs = tabsOnGraph(openTabs, browser.graphPage);
    const leftTasks = new Map(goneTabs);
    for (const tab of openTabs) {
      if (!tabs.includes(tab)) leftTasks.set(tab.id, { how: "closed" });
    }
    const changes = [...waitingChanges];
    const tasks = placeTabs(
      removeTabs(applyChanges(saved, changes), leftTasks),
      tabs,
      browser.newTaskId,
    );
    if (JSON.stringify(tasks) !== JSON.stringify(saved)) {
      await browser.saveTasks(tasks);
    }
    finishChanges(changes);

    const ready = tabsReadyToGroup(tasks, tabs);
    if (ready.length === 0) return;
    const group = await prepareGrouping(
      ready.slice(0, tabsGroupedPerSave),
      tasks,
      tabs,
    );
    const laterChanges = [...waitingChanges];
    await browser.saveTasks(group(applyChanges(tasks, laterChanges)));
    finishChanges(laterChanges);
    if (ready.length > tabsGroupedPerSave) void update();
  });

  async function prepareGrouping(
    newTabs: readonly OpenTab[],
    tasks: readonly SavedTask[],
    tabs: readonly OpenTab[],
  ): Promise<(tasks: readonly SavedTask[]) => readonly SavedTask[]> {
    const compared = [...groupedTabs(tasks, tabs), ...newTabs];
    const howAlikePages = await comparePages(compared);
    const places = new Map(compared.map(({ id }, place) => [id, place]));
    const placeOf = (tabId: number) => places.get(tabId) ?? -1;
    const howAlike: HowAlike = (tabId, otherTabId) =>
      howAlikePages(placeOf(tabId), placeOf(otherTabId));
    return (tasks) =>
      newTabs.reduce(
        (grouped, tab) =>
          groupTab(tab, grouped, compared, howAlike, browser.closeEnough),
        tasks,
      );
  }

  async function comparePages(pages: readonly PageToRead[]): Promise<HowAlike> {
    try {
      const howAlike = await browser.comparePages(pages);
      await browser.saveCanGroup(true);
      return howAlike;
    } catch (error) {
      await browser.saveCanGroup(false);
      throw error;
    }
  }

  function removeTab(tabId: number, gone: GoneTab): Promise<void> {
    goneTabs.set(tabId, gone);
    return update();
  }

  function changeTask(change: TaskChange): Promise<void> {
    return new Promise((onSaved) => {
      waitingChanges.push({ change, onSaved });
      void update();
    });
  }

  function finishChanges(changes: typeof waitingChanges): void {
    waitingChanges.splice(0, changes.length);
    for (const { onSaved } of changes) onSaved();
  }

  return { update, removeTab, changeTask };
}

function applyChanges(
  tasks: readonly SavedTask[],
  waiting: readonly { change: TaskChange }[],
): SavedTask[] {
  return changeTasks(
    tasks,
    waiting.map(({ change }) => change),
  );
}
