import { nodeId, type GraphNode, type TabNode } from "./graph.ts";
import { openTabIds, type SavedTask } from "./saved-tasks.ts";

export function addTasks(
  tabNodes: readonly TabNode[],
  tasks: readonly SavedTask[],
): GraphNode[] {
  const shown = new Set(tabNodes.map((node) => nodeId(node)));
  const taskNodes = tasks
    .filter(({ waitsFor }) => waitsFor !== "grouping")
    .map((task) => ({
      taskId: `task:${task.id}` as const,
      title: task.name,
      tabIds: openTabIds(task).filter((tabId) => shown.has(tabId)),
    }))
    .filter(({ tabIds }) => tabIds.length > 0);
  const taskOfTab = new Map(
    taskNodes.flatMap(({ taskId, tabIds }) =>
      tabIds.map((tabId) => [tabId, taskId] as const),
    ),
  );
  return [
    ...tabNodes.map((node) => {
      const inTask = taskOfTab.get(node.tabId);
      return inTask ? { ...node, inTask } : node;
    }),
    ...taskNodes.map(({ taskId, title, tabIds }) => ({
      taskId,
      title,
      tabCount: tabIds.length,
    })),
  ];
}
