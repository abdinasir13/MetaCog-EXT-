import { joinTasks, moveTab, type MoveTarget } from "./moving.ts";
import type { SavedTask } from "./saved-tasks.ts";
import { isObject } from "./session.ts";

export type TaskChange =
  | { how: "renamed"; taskId: string; name: string }
  | { how: "moved"; tabId: number; to: MoveTarget }
  | { how: "joined"; tabId: number; otherTabId: number };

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
  }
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
