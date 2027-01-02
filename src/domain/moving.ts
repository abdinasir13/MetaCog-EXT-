import { nameTask } from "./naming.ts";
import {
  openTabIds,
  type OpenPage,
  type SavedPage,
  type SavedTask,
} from "./saved-tasks.ts";

export type MoveTarget = { newTaskId: string } | { taskOfTab: number };

export function moveTab(
  tasks: readonly SavedTask[],
  tabId: number,
  to: MoveTarget,
): SavedTask[] {
  const source = taskOfTab(tasks, tabId);
  const page = source?.pages.find((page) => isTab(page, tabId));
  if (!source || !page) return [...tasks];
  const isAlone = source.pages.length === 1;
  if ("newTaskId" in to) {
    const isMoved = tasks.some(({ id }) => id === to.newTaskId);
    if (isAlone || isMoved) return [...tasks];
    const started = { id: to.newTaskId, name: nameOf([page]), pages: [] };
    return movePage(page, source, started, [...tasks, started]);
  }
  const target = taskOfTab(tasks, to.taskOfTab);
  if (!target || target === source) return [...tasks];
  return isAlone
    ? settle(tabId, putInto(target, source, tasks))
    : movePage(page, source, target, tasks);
}

export function joinTasks(
  tasks: readonly SavedTask[],
  tabId: number,
  otherTabId: number,
): SavedTask[] {
  const task = taskOfTab(tasks, tabId);
  const other = taskOfTab(tasks, otherTabId);
  if (!task || !other || task === other) return [...tasks];
  const { name, namedBy } =
    task.namedBy === undefined && other.namedBy === "user" ? other : task;
  return putInto(task, other, tasks).map((joined) =>
    joined.id === task.id ? { ...joined, name, namedBy } : joined,
  );
}

export function areSeparated(task: SavedTask, otherTask: SavedTask): boolean {
  return (
    (task.keptApartFrom?.includes(otherTask.id) ?? false) ||
    (otherTask.keptApartFrom?.includes(task.id) ?? false)
  );
}

export function separationsOf(
  joining: readonly SavedTask[],
  tasks: readonly SavedTask[],
): string[] {
  return tasks
    .filter((task) => !joining.includes(task))
    .filter((task) => joining.some((joined) => areSeparated(joined, task)))
    .map(({ id }) => id);
}

function putInto(
  target: SavedTask,
  other: SavedTask,
  tasks: readonly SavedTask[],
): SavedTask[] {
  const separations = separationsOf([target, other], tasks);
  const joined: SavedTask = {
    ...target,
    waitsFor: undefined,
    pages: [...target.pages, ...other.pages],
    keptApartFrom: separations.length > 0 ? separations : undefined,
  };
  return tasks.flatMap((task) => {
    if (task === target) return [joined];
    return task === other ? [] : [task];
  });
}

function movePage(
  page: OpenPage,
  source: SavedTask,
  target: SavedTask,
  tasks: readonly SavedTask[],
): SavedTask[] {
  const moved: SavedTask = {
    ...target,
    waitsFor: undefined,
    pages: [...target.pages, page],
    keptApartFrom: [...separationsOf([source, target], tasks), source.id],
  };
  const pages = source.pages.filter((other) => other !== page);
  const left: SavedTask = { ...source, pages, name: nameWithout(page, source) };
  return settle(
    page.tabId,
    tasks.map((task) => {
      if (task === source) return left;
      return task === target ? moved : task;
    }),
  );
}

function settle(tabId: number, tasks: readonly SavedTask[]): SavedTask[] {
  return tasks.map((task) => ({
    ...task,
    pages: task.pages.map((page) =>
      isTab(page, tabId)
        ? { ...page, waitsFor: undefined, fromSearch: undefined }
        : page,
    ),
  }));
}

function nameWithout(page: OpenPage, { name, namedBy, pages }: SavedTask) {
  const isNamedAfterPage = namedBy === undefined && name === nameOf([page]);
  const openPages = pages.flatMap((other) =>
    other !== page && other.state === "open" ? [other] : [],
  );
  return isNamedAfterPage && openPages.length > 0 ? nameOf(openPages) : name;
}

function nameOf(pages: readonly OpenPage[]): string {
  const tabs = pages.map((page) => ({ ...page, id: page.tabId }));
  return nameTask({ tabIds: tabs.map(({ id }) => id) }, tabs, () => 0);
}

function taskOfTab(
  tasks: readonly SavedTask[],
  tabId: number,
): SavedTask | undefined {
  return tasks.find((task) => openTabIds(task).includes(tabId));
}

export function isTab(page: SavedPage, tabId: number): page is OpenPage {
  return page.state === "open" && page.tabId === tabId;
}
