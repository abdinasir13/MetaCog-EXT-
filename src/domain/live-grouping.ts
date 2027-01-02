import type { ListedTab, OpenTab } from "./graph.ts";
import { addTab, type HowAlike, type TabToGroup } from "./grouping.ts";
import { nameTask } from "./naming.ts";
import type { TabArrival } from "./page-visit.ts";
import {
  matchTabs,
  openTabIds,
  removeTabs,
  toOpen,
  type SavedTask,
} from "./saved-tasks.ts";
import { searchText } from "./search.ts";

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
      return placeLinkedTab(tab, arrival.fromTabId, tasks);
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
  const listed = new Set(tabs.map(({ id }) => id));
  const openTasks = tasks
    .map((task) => ({
      task,
      tabIds: groupedTabIds(task).filter((tabId) => listed.has(tabId)),
    }))
    .filter(({ tabIds }) => tabIds.length > 0);
  const linkedTo = openTasks.find(({ task }) =>
    openTabIds(task).includes(tab.id),
  );
  const found = addTab(
    { ...toTabToGroup(tab), linkedFromTabId: linkedTo?.tabIds[0] },
    tabWaitingForNext(tasks, tabs),
    openTasks,
    howAlike,
    closeEnough,
  ).find(({ tabIds }) => tabIds.includes(tab.id));
  if (!found) return [...tasks];

  const joining = tasks.filter((task) =>
    openTabIds(task).some((tabId) => found.tabIds.includes(tabId)),
  );
  const matchedNothing = found.tabIds.length === 1 && !isSearch(tab);
  const joined: SavedTask = {
    id: joining[0].id,
    name: nameTask(found, tabs, howAlike),
    pages: joining
      .flatMap(({ pages }) => pages)
      .map((page) =>
        page.state === "open" && page.tabId === tab.id ? toOpen(tab) : page,
      ),
    ...(matchedNothing && { waitsFor: "next tab" }),
  };
  return tasks.flatMap((task) => {
    if (task === joining[0]) return [joined];
    return joining.includes(task) ? [] : [task];
  });
}

function placeLinkedTab(
  tab: OpenTab,
  fromTabId: number,
  tasks: readonly SavedTask[],
): SavedTask[] {
  const isGrouped = tasks.some((task) => groupedTabIds(task).includes(tab.id));
  const source = tasks.find((task) => openTabIds(task).includes(fromTabId));
  if (isGrouped || !source || openTabIds(source).includes(tab.id)) {
    return [...tasks];
  }
  const { waitsFor, ...task } = source;
  const joined: SavedTask = {
    ...task,
    pages: [...task.pages, { ...toOpen(tab), waitsFor: "grouping" }],
    ...(waitsFor === "grouping" && { waitsFor }),
  };
  return withoutTabs(tasks, [tab.id]).map((other) =>
    other.id === source.id ? joined : other,
  );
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

function isSearch({ address }: OpenTab): boolean {
  return searchText(address) !== undefined;
}

function waitsForGrouping({ waitsFor }: SavedTask): boolean {
  return waitsFor === "grouping";
}
