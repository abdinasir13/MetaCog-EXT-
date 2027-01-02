import type { ListedTab, OpenTab } from "./graph.ts";
import {
  addTab,
  type HowAlike,
  type TabToGroup,
  type Task,
} from "./grouping.ts";
import { areSeparated, isTab, separationsOf } from "./moving.ts";
import { nameTask } from "./naming.ts";
import type { TabArrival } from "./page-visit.ts";
import {
  isSearch,
  matchTabs,
  openTabIds,
  removeTabs,
  showTab,
  toOpen,
  type SavedPage,
  type SavedTask,
} from "./saved-tasks.ts";

export function placeTabs(
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
  newTaskId: () => string,
): SavedTask[] {
  const linkedTabIds = tasks.filter(waitsForGrouping).flatMap(newLinkedTabIds);
  const grouped = matchTabs(
    tasks.filter((task) => !waitsForGrouping(task)),
    tabs.filter(({ id }) => !linkedTabIds.includes(id)),
  );
  const ungroupedTabs = withoutTabsIn(grouped, tabs);
  const inGroupedTask = grouped.flatMap(openTabIds);
  const waiting = withoutTabs(
    matchTabs(tasks.filter(waitsForGrouping), ungroupedTabs),
    inGroupedTask,
  );
  const started = withoutTabsIn(waiting, ungroupedTabs)
    .toSorted((tab, otherTab) => tab.id - otherTab.id)
    .map((tab) => startTask(tab, newTaskId()));
  return [...grouped, ...waiting, ...started];
}

export function placeArrivedTab(
  arrival: TabArrival,
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
  newTaskId: () => string,
): SavedTask[] {
  const tab = tabs.find(({ id }) => id === arrival.tabId);
  if (!tab) return [...tasks];
  switch (arrival.how) {
    case "typed":
      return placeTabs(withoutTabs(tasks, [tab.id]), [tab], newTaskId);
    case "opened by link":
      return placeLinkedTab(
        tab,
        arrival.fromTabId,
        tasks,
        tabs.find(({ id }) => id === arrival.fromTabId),
      );
    case "back or forward":
      return replacePage(tasks, tab.id, (page) => ({
        ...page,
        ...toOpen(tab),
      }));
  }
}

export function tabsReadyToGroup(
  tasks: readonly SavedTask[],
  tabs: readonly ListedTab[],
): ListedTab[] {
  return tasks
    .flatMap((task) =>
      waitsForGrouping(task)
        ? openTabIds(task).slice(0, 1)
        : newLinkedTabIds(task),
    )
    .flatMap((tabId) => tabs.find(({ id }) => id === tabId) ?? [])
    .filter(isReadyToGroup);
}

export function groupedTabs(
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
): OpenTab[] {
  const grouped = new Set(tasks.flatMap(groupedTabIds));
  return tabs.filter(({ id }) => grouped.has(id));
}

export function groupTab(
  tab: OpenTab,
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
  howAlike: HowAlike,
  closeEnough: number,
): SavedTask[] {
  const ownTask = tasks.find((task) => openTabIds(task).includes(tab.id));
  if (!ownTask || groupedTabIds(ownTask).includes(tab.id)) return [...tasks];
  const listed = new Set(tabs.map(({ id }) => id));
  const openTasks = tasks
    .filter((task) => task === ownTask || mayJoin([task], [ownTask]))
    .map((task) => ({
      task,
      tabIds: groupedTabIds(task).filter((tabId) => listed.has(tabId)),
    }))
    .filter(({ tabIds }) => tabIds.length > 0);
  const linkedTo = openTasks.find(({ task }) => task === ownTask);
  const previousTab = tabWaitingForNext(tasks, tabs);
  const found = addTab(
    { ...toTabToGroup(tab), linkedFromTabId: linkedTo?.tabIds[0] },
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
    pages: replacePage(joining, tab.id, (page) => ({
      ...showTab(page, tab),
      waitsFor: undefined,
    })).flatMap(({ pages }) => pages),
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

function placeLinkedTab(
  tab: OpenTab,
  fromTabId: number,
  tasks: readonly SavedTask[],
  fromTab: OpenTab | undefined,
): SavedTask[] {
  const isGrouped = tasks.some((task) => groupedTabIds(task).includes(tab.id));
  const source = tasks.find((task) => openTabIds(task).includes(fromTabId));
  if (isGrouped || !source || openTabIds(source).includes(tab.id)) {
    return [...tasks];
  }
  const { waitsFor, ...task } = source;
  const fromPage = task.pages.find((page) => isTab(page, fromTabId));
  const fromSearch = [fromTab, fromPage].find((page) => page && isSearch(page));
  const opened = { ...toOpen(tab), fromSearch: fromSearch?.address };
  const joined: SavedTask = {
    ...task,
    pages: [...task.pages, { ...opened, waitsFor: "grouping" }],
    ...(waitsFor === "grouping" && { waitsFor }),
  };
  return withoutTabs(tasks, [tab.id]).map((other) =>
    other.id === source.id ? joined : other,
  );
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

function withoutTabs(
  tasks: readonly SavedTask[],
  tabIds: readonly number[],
): SavedTask[] {
  return removeTabs(
    tasks,
    new Map(tabIds.map((tabId) => [tabId, { how: "closed" }])),
  );
}

function groupedTabIds(task: SavedTask): number[] {
  if (waitsForGrouping(task)) return [];
  const linked = newLinkedTabIds(task);
  return openTabIds(task).filter((tabId) => !linked.includes(tabId));
}

function newLinkedTabIds({ pages }: SavedTask): number[] {
  return pages.flatMap((page) =>
    page.state === "open" && page.waitsFor === "grouping" ? [page.tabId] : [],
  );
}

function toTabToGroup(tab: OpenTab): TabToGroup {
  return { id: tab.id, isSearch: isSearch(tab) };
}

function replacePage(
  tasks: readonly SavedTask[],
  tabId: number,
  change: (page: SavedPage) => SavedPage,
): SavedTask[] {
  return tasks.map((task) => ({
    ...task,
    pages: task.pages.map((page) => (isTab(page, tabId) ? change(page) : page)),
  }));
}

function waitsForGrouping({ waitsFor }: SavedTask): boolean {
  return waitsFor === "grouping";
}
