import { joinTasks, moveTab, type MoveTarget } from "./moving.ts";
import {
  openTabIds,
  removeTabs,
  toOpen,
  type SavedTask,
} from "./saved-tasks.ts";
import { isObject } from "./session.ts";

export type TaskChange =
  | { how: "renamed"; taskId: string; name: string }
  | { how: "moved"; tabId: number; to: MoveTarget }
  | { how: "joined"; tabId: number; otherTabId: number }
  | { how: "search reopened"; tabId: number; taskId: string; address: string };

export function changeTasks(
  tasks: readonly SavedTask[],
  changes: readonly TaskChange[],
): SavedTask[] {
  return changes.reduce<SavedTask[]>(changeTask, [...tasks]);
}

export function isTaskChange(value: unknown): value is TaskChange {
  if (!isObject(value)) return false;
  switch (value.how) {
    case "renamed":
      return typeof value.taskId === "string" && typeof value.name === "string";
    case "moved":
      return Number.isInteger(value.tabId) && isMoveTarget(value.to);
    case "joined":
      return (
        Number.isInteger(value.tabId) && Number.isInteger(value.otherTabId)
      );
    case "search reopened":
      return (
        Number.isInteger(value.tabId) &&
        typeof value.taskId === "string" &&
        typeof value.address === "string"
      );
    default:
      return false;
  }
}

function isMoveTarget(value: unknown): value is MoveTarget {
  return (
    isObject(value) &&
    (typeof value.newTaskId === "string" || Number.isInteger(value.taskOfTab))
  );
}

function changeTask(
  tasks: readonly SavedTask[],
  change: TaskChange,
): SavedTask[] {
  switch (change.how) {
    case "renamed":
      return renameTask(tasks, change.taskId, change.name);
    case "moved":
      return moveTab(tasks, change.tabId, change.to);
    case "joined":
      return joinTasks(tasks, change.tabId, change.otherTabId);
    case "search reopened":
      return reopenSearch(tasks, change);
  }
}

function reopenSearch(
  tasks: readonly SavedTask[],
  { tabId, taskId, address }: Extract<TaskChange, { how: "search reopened" }>,
): SavedTask[] {
  const task = tasks.find(({ id }) => id === taskId);
  if (!task || openTabIds(task).includes(tabId)) return [...tasks];
  const page = toOpen({ id: tabId, title: "", address });
  const matched = tasks.find((other) => openTabIds(other).includes(tabId));
  const wasKept = matched !== undefined && matched.waitsFor !== "grouping";
  const how = wasKept ? "window closed" : "closed";
  return removeTabs(tasks, new Map([[tabId, { how }]])).map((other) =>
    other.id === taskId ? { ...other, pages: [...other.pages, page] } : other,
  );
}

function renameTask(
  tasks: readonly SavedTask[],
  taskId: string,
  name: string,
): SavedTask[] {
  const typedName = name.trim();
  return tasks.map((task) =>
    task.id === taskId && typedName !== "" && typedName !== task.name
      ? { ...task, name: typedName, namedBy: "user" }
      : task,
  );
}
