import { loadTasks, saveTasks } from "./browser-storage.ts";
import {
  graphPage,
  listOpenTabs,
  onExtensionStarted,
  onTabGone,
  onTabsChanged,
} from "./browser-tabs.ts";
import { tabsOnGraph } from "./domain/graph.ts";
import { createTaskSaver } from "./task-saver.ts";

const saver = createTaskSaver({
  loadTasks,
  saveTasks,
  listTabs: async () => tabsOnGraph(await listOpenTabs(), graphPage),
});

onExtensionStarted(() => void saver.update());
onTabsChanged(() => void saver.update());
onTabGone((tabId, gone) => void saver.removeTab(tabId, gone));
