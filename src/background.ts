import { loadTasks, saveTasks } from "./browser-storage.ts";
import {
  graphPage,
  listOpenTabs,
  onExtensionStarted,
  onPagesToCompare,
  onTabGone,
  onTabsChanged,
} from "./browser-tabs.ts";
import { tabsOnGraph } from "./domain/graph.ts";
import { createOnDeviceModel } from "./on-device-model.ts";
import { createTaskSaver } from "./task-saver.ts";

const saver = createTaskSaver({
  loadTasks,
  saveTasks,
  listTabs: async () => tabsOnGraph(await listOpenTabs(), graphPage),
});

const onDeviceModel = createOnDeviceModel(async (address) => {
  const file = await fetch(address);
  return new Uint8Array(await file.arrayBuffer());
});

onExtensionStarted(() => void saver.update());
onTabsChanged(() => void saver.update());
onTabGone((tabId, gone) => void saver.removeTab(tabId, gone));
onPagesToCompare(async (pages) => {
  const howAlike = await onDeviceModel.comparePages(pages);
  return pages.map((_, page) =>
    pages.map((_, otherPage) => howAlike(page, otherPage)),
  );
});
