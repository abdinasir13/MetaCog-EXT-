import {
  nodeId,
  type GraphNode,
  type SearchNode,
  type TabNode,
  type TaskNode,
} from "./graph.ts";
import { isSearch, type OpenPage, type SavedTask } from "./saved-tasks.ts";
import { searchText } from "./search.ts";

const taskIdStart = "task:";

export function savedTaskId(taskId: TaskNode["taskId"]): string {
  return taskId.slice(taskIdStart.length);
}

export function addTasks(
  tabNodes: readonly TabNode[],
  tasks: readonly SavedTask[],
): GraphNode[] {
  const shown = new Set(tabNodes.map((node) => nodeId(node)));
  const shownTasks = tasks
    .filter(({ waitsFor }) => waitsFor !== "grouping")
    .map((task) => ({
      taskId: `${taskIdStart}${task.id}` as const,
      title: task.name,
      pages: task.pages
        .filter((page) => page.state === "open")
        .filter(({ tabId }) => shown.has(tabId)),
    }))
    .filter(({ pages }) => pages.length > 0);
  const searches = shownTasks.flatMap(({ taskId, pages }) =>
    searchesIn(taskId, pages),
  );
  const searchOfTab = new Map(
    searches.map((search) => [search.openTabId, search]),
  );
  const placeOfTab = new Map(
    shownTasks.flatMap(({ taskId, pages }) =>
      pages.map((page) => {
        const inSearch = searchIdOf(taskId, searchOf(page));
        const place = { inTask: taskId, ...(inSearch && { inSearch }) };
        return [page.tabId, place] as const;
      }),
    ),
  );
  return [
    ...tabNodes.map(
      (node) =>
        searchOfTab.get(node.tabId) ?? {
          ...node,
          ...placeOfTab.get(node.tabId),
        },
    ),
    ...searches.filter(({ openTabId }) => openTabId === undefined),
    ...shownTasks.map(({ taskId, title, pages }) => ({
      taskId,
      title,
      tabCount: pages.length,
    })),
  ];
}

function searchesIn(
  taskId: TaskNode["taskId"],
  pages: readonly OpenPage[],
): SearchNode[] {
  const searches = new Map<string, SearchNode>();
  const add = (address: string | undefined, openTabId?: number) => {
    const searchId = searchIdOf(taskId, address);
    if (!searchId || address === undefined || searches.has(searchId)) return;
    searches.set(searchId, {
      searchId,
      title: searchText(address) ?? "",
      address,
      inTask: taskId,
      ...(openTabId !== undefined && { openTabId }),
    });
  };
  for (const page of pages) if (isSearch(page)) add(page.address, page.tabId);
  for (const page of pages) add(searchOf(page));
  return [...searches.values()];
}

function searchOf(page: OpenPage): string | undefined {
  return isSearch(page) ? undefined : page.fromSearch;
}

function searchIdOf(
  taskId: TaskNode["taskId"],
  address: string | undefined,
): SearchNode["searchId"] | undefined {
  const text = address === undefined ? undefined : searchText(address);
  return text === undefined ? undefined : `search:${taskId}:${text}`;
}
