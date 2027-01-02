import { tabsOnGraph, type ListedTab, type OpenTab } from "./domain/graph.ts";
import type { HowAlike } from "./domain/grouping.ts";
import {
  groupedTabs,
  groupTab,
  placeArrivedTab,
  placeTabs,
  tabsReadyToGroup,
} from "./domain/live-grouping.ts";
import type { PageToRead } from "./domain/page-text.ts";
import type { TabArrival } from "./domain/page-visit.ts";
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
  const arrivals: TabArrival[] = [];
  const waitingChanges: { change: TaskChange; onSaved: () => void }[] = [];

  const update = oneAtATime(async () => {
    const saved = await browser.loadTasks();
    const arrived = [...arrivals];
    const listed = await browser.listTabs();
    const openTabs = listed.filter(({ id }) => !goneTabs.has(id));
    const tabs = tabsOnGraph(openTabs, browser.graphPage);
    const leftTasks = new Map(goneTabs);
    for (const tab of openTabs) {
      if (!tabs.includes(tab)) leftTasks.set(tab.id, { how: "closed" });
    }
    const changes = [...waitingChanges];
    const withArrivals = arrived.reduce<readonly SavedTask[]>(
      (tasks, arrival) =>
        placeArrivedTab(arrival, tasks, openTabs, browser.newTaskId),
      applyChanges(saved, changes),
    );
    const tasks = placeTabs(
      removeTabs(withArrivals, leftTasks),
      tabs,
      browser.newTaskId,
    );
    if (JSON.stringify(tasks) !== JSON.stringify(saved)) {
      await browser.saveTasks(tasks);
    }
    arrivals.splice(0, arrived.length);
    finishChanges(changes);

    const stillArriving = new Set(arrivals.map(({ tabId }) => tabId));
    const ready = tabsReadyToGroup(tasks, tabs).filter(
      ({ id }) => !stillArriving.has(id),
    );
    if (ready.length === 0) return;
    const group = await prepareGrouping(
      ready.slice(0, tabsGroupedPerSave),
      tasks,
      tabs,
    );
    const laterChanges = [...waitingChanges];
    const grouped = group(applyChanges(tasks, laterChanges));
    await browser.saveTasks(grouped);
    finishChanges(laterChanges);
    if (tabsReadyToGroup(grouped, tabs).length > 0) void update();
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

  function addArrival(arrival: TabArrival): Promise<void> {
    arrivals.push(arrival);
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

  return { update, removeTab, addArrival, changeTask };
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
