import type { ListedTab, OpenTab } from "./graph.ts";
import {
  addTab,
  type HowAlike,
  type TabToGroup,
  type Task,
} from "./grouping.ts";
import { areSeparated, separationsOf } from "./moving.ts";
import { nameTask } from "./naming.ts";
import { matchTabs, openTabIds, type SavedTask } from "./saved-tasks.ts";
import { searchText } from "./search.ts";

export function placeTabs(
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
  newTaskId: () => string,
): SavedTask[] {
  const grouped = matchTabs(
    tasks.filter((task) => !waitsForGrouping(task)),
    tabs,
  );
  const ungroupedTabs = withoutTabsIn(grouped, tabs);
  const inGroupedTask = new Set(grouped.flatMap(openTabIds));
  const waiting = matchTabs(
    tasks.filter(waitsForGrouping),
    ungroupedTabs,
  ).filter((task) => !openTabIds(task).some((id) => inGroupedTask.has(id)));
  const started = withoutTabsIn(waiting, ungroupedTabs)
    .toSorted((tab, otherTab) => tab.id - otherTab.id)
    .map((tab) => startTask(tab, newTaskId()));
  return [...grouped, ...waiting, ...started];
}

export function tabsReadyToGroup(
  tasks: readonly SavedTask[],
  tabs: readonly ListedTab[],
): ListedTab[] {
  return tasks
    .filter(waitsForGrouping)
    .flatMap(openTabIds)
    .flatMap((tabId) => tabs.find(({ id }) => id === tabId) ?? [])
    .filter(isReadyToGroup);
}

export function groupedTabs(
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
): OpenTab[] {
  return withoutTabsIn(tasks.filter(waitsForGrouping), tabs);
}

export function groupTab(
  tab: OpenTab,
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
  howAlike: HowAlike,
  closeEnough: number,
): SavedTask[] {
  const isUngrouped = tasks.some(
    (task) => waitsForGrouping(task) && openTabIds(task).includes(tab.id),
  );
  if (!isUngrouped) return [...tasks];
  const listed = new Set(tabs.map(({ id }) => id));
  const openTasks = tasks
    .filter((task) => !waitsForGrouping(task))
    .map((task) => ({
      tabIds: openTabIds(task).filter((tabId) => listed.has(tabId)),
    }))
    .filter(({ tabIds }) => tabIds.length > 0);
  const previousTab = tabWaitingForNext(tasks, tabs);
  const found = addTab(
    toTabToGroup(tab),
    previousTab,
    openTasks,
    howAlike,
    closeEnough,
    (task, otherTask) =>
      mayJoin(savedTasksOf(task, tasks), savedTasksOf(otherTask, tasks)),
  ).find(({ tabIds }) => tabIds.includes(tab.id));
  if (!found) return [...tasks];

  const joining = tasks.filter((task) =>
    openTabIds(task).some((tabId) => found.tabIds.includes(tabId)),
  );
  const matchedNothing = found.tabIds.length === 1 && !isSearch(tab);
  const typedName = joining.find(({ namedBy }) => namedBy === "user")?.name;
  const separations = separationsOf(joining, tasks);
  const joined: SavedTask = {
    id: joining[0].id,
    name: typedName ?? nameTask(found, tabs, howAlike),
    ...(typedName !== undefined && { namedBy: "user" }),
    pages: joining.flatMap(({ pages }) => pages),
    ...(separations.length > 0 && { keptApartFrom: separations }),
    ...(matchedNothing && { waitsFor: "next tab" }),
  };
  return tasks.flatMap((task) => {
    if (task === joining[0]) return [joined];
    if (joining.includes(task)) return [];
    return [
      isTaskOf(previousTab, task) ? { ...task, waitsFor: undefined } : task,
    ];
  });
}

function mayJoin(
  tasks: readonly SavedTask[],
  otherTasks: readonly SavedTask[],
): boolean {
  const wouldLoseName = [tasks, otherTasks].every((group) =>
    group.some(({ namedBy }) => namedBy === "user"),
  );
  return (
    !wouldLoseName &&
    !tasks.some((task) =>
      otherTasks.some((otherTask) => areSeparated(task, otherTask)),
    )
  );
}

function savedTasksOf(
  { tabIds }: Task,
  savedTasks: readonly SavedTask[],
): SavedTask[] {
  return savedTasks.filter((task) =>
    openTabIds(task).some((tabId) => tabIds.includes(tabId)),
  );
}

function isTaskOf(tab: TabToGroup | undefined, task: SavedTask): boolean {
  return tab !== undefined && openTabIds(task).includes(tab.id);
}

function startTask(tab: OpenTab, id: string): SavedTask {
  const { id: tabId, title, address } = tab;
  return {
    id,
    name: nameTask({ tabIds: [tabId] }, [tab], () => 0),
    pages: [{ state: "open", tabId, title, address }],
    waitsFor: "grouping",
  };
}

function isReadyToGroup(tab: ListedTab): boolean {
  if (isSearch(tab)) return true;
  const isBlank = tab.address === "" || tab.address === "about:blank";
  return !tab.isLoading && !isBlank;
}

function tabWaitingForNext(
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
): TabToGroup | undefined {
  const waiting = tasks
    .filter(({ waitsFor }) => waitsFor === "next tab")
    .flatMap(openTabIds);
  const tab = tabs.find(({ id }) => waiting.includes(id));
  return tab && toTabToGroup(tab);
}

function withoutTabsIn<T extends OpenTab>(
  tasks: readonly SavedTask[],
  tabs: readonly T[],
): T[] {
  const inTask = new Set(tasks.flatMap(openTabIds));
  return tabs.filter(({ id }) => !inTask.has(id));
}

function toTabToGroup(tab: OpenTab): TabToGroup {
  return { id: tab.id, isSearch: isSearch(tab) };
}

function isSearch({ address }: OpenTab): boolean {
  return searchText(address) !== undefined;
}

function waitsForGrouping({ waitsFor }: SavedTask): boolean {
  return waitsFor === "grouping";
}
