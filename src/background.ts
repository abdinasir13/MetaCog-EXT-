import {
  addVectors,
  loadTasks,
  loadVectors,
  removeVectors,
  saveCanGroup,
  saveTasks,
} from "./browser-storage.ts";
import {
  graphPage,
  listOpenTabs,
  onExtensionStarted,
  onPagesToCompare,
  onTabArrived,
  onTabGone,
  onTabsChanged,
  onTaskChange,
} from "./browser-tabs.ts";
import { closeEnough, createOnDeviceModel } from "./on-device-model.ts";
import { createTaskSaver } from "./task-saver.ts";

const onDeviceModel = createOnDeviceModel(
  async (address) => {
    const file = await fetch(address);
    return new Uint8Array(await file.arrayBuffer());
  },
  { load: loadVectors, add: addVectors, remove: removeVectors },
);

const saver = createTaskSaver({
  loadTasks,
  saveTasks,
  saveCanGroup,
  listTabs: listOpenTabs,
  graphPage,
  newTaskId: () => crypto.randomUUID(),
  comparePages: onDeviceModel.comparePages,
  closeEnough,
});

onExtensionStarted(() => void saver.update());
onTabsChanged(() => void saver.update());
onTabGone((tabId, gone) => void saver.removeTab(tabId, gone));
onTabArrived((arrival) => void saver.addArrival(arrival));
onTaskChange(saver.changeTask);
onPagesToCompare(async (pages) => {
  const howAlike = await onDeviceModel.comparePages(pages);
  return pages.map((_, page) =>
    pages.map((_, otherPage) => howAlike(page, otherPage)),
  );
});
