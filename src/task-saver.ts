import type { OpenTab } from "./domain/graph.ts";
import {
  matchTabs,
  removeTabs,
  type GoneTab,
  type SavedTask,
} from "./domain/saved-tasks.ts";
import { oneAtATime } from "./scheduling.ts";

export function createTaskSaver(browser: {
  loadTasks: () => Promise<SavedTask[]>;
  saveTasks: (tasks: readonly SavedTask[]) => Promise<void>;
  listTabs: () => Promise<OpenTab[]>;
}) {
  const goneTabs = new Map<number, GoneTab>();

  const update = oneAtATime(async () => {
    const saved = await browser.loadTasks();
    const listed = await browser.listTabs();
    const openTabs = listed.filter(({ id }) => !goneTabs.has(id));
    const tasks = matchTabs(removeTabs(saved, goneTabs), openTabs);
    if (JSON.stringify(tasks) === JSON.stringify(saved)) return;
    await browser.saveTasks(tasks);
  });

  function removeTab(tabId: number, gone: GoneTab): Promise<void> {
    goneTabs.set(tabId, gone);
    return update();
  }

  return { update, removeTab };
}
