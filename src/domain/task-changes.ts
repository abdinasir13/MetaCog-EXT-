import type { SavedTask } from "./saved-tasks.ts";
import { isObject } from "./session.ts";

export type TaskChange = { how: "renamed"; taskId: string; name: string };

export function changeTasks(
  tasks: readonly SavedTask[],
  changes: readonly TaskChange[],
): SavedTask[] {
  return changes.reduce<SavedTask[]>(renameTask, [...tasks]);
}

export function isTaskChange(value: unknown): value is TaskChange {
  return (
    isObject(value) &&
    value.how === "renamed" &&
    typeof value.taskId === "string" &&
    typeof value.name === "string"
  );
}

function renameTask(
  tasks: readonly SavedTask[],
  { taskId, name }: TaskChange,
): SavedTask[] {
  const typedName = name.trim();
  return tasks.map((task) =>
    task.id === taskId && typedName !== "" && typedName !== task.name
      ? { ...task, name: typedName, namedBy: "user" }
      : task,
  );
}
