import {
  nodeId,
  tabToSelect,
  taskOf,
  type GraphNode,
  type NodeId,
  type TaskNode,
} from "./graph.ts";
import type { TaskChange } from "./task-changes.ts";

export type NodeMenu = {
  heading: string;
  items: readonly { label: string; change: TaskChange }[];
  whenEmpty: string;
};

export function menuOf(
  graph: readonly GraphNode[],
  id: NodeId,
  newTaskId: string,
): NodeMenu | undefined {
  const node = graph.find((node) => nodeId(node) === id);
  if (!node) return undefined;
  if ("taskId" in node) {
    const [tabId] = tabsIn(graph, node.taskId);
    return {
      heading: "Join with",
      items: otherTasks(graph, node.taskId).map(
        ({ label, tabId: otherTabId }) => ({
          label,
          change: { how: "joined", tabId, otherTabId },
        }),
      ),
      whenEmpty: "There are no other tasks to join with",
    };
  }
  const tabId = tabToSelect(node);
  if (tabId === undefined) return undefined;
  const ownTask = taskOf(node);
  const isAlone = ownTask === undefined || tabsIn(graph, ownTask).length === 1;
  const newTask = {
    label: "New task",
    change: { how: "moved", tabId, to: { newTaskId } },
  } as const;
  return {
    heading: "Move tab to",
    items: [
      ...(isAlone ? [] : [newTask]),
      ...otherTasks(graph, ownTask).map(({ label, tabId: taskOfTab }) => ({
        label,
        change: { how: "moved", tabId, to: { taskOfTab } } as const,
      })),
    ],
    whenEmpty: "There are no other tasks to move this tab to",
  };
}

function otherTasks(
  graph: readonly GraphNode[],
  ownTask: TaskNode["taskId"] | undefined,
): { label: string; tabId: number }[] {
  return graph
    .filter((node) => "taskId" in node)
    .filter(({ taskId }) => taskId !== ownTask)
    .toSorted((task, otherTask) => task.title.localeCompare(otherTask.title))
    .flatMap(({ taskId, title }) =>
      tabsIn(graph, taskId)
        .slice(0, 1)
        .map((tabId) => ({ label: title, tabId })),
    );
}

function tabsIn(
  graph: readonly GraphNode[],
  taskId: TaskNode["taskId"],
): number[] {
  return graph.flatMap((node) =>
    taskOf(node) === taskId ? (tabToSelect(node) ?? []) : [],
  );
}
