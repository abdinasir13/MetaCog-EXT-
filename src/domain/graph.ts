export type OpenTab = { id: number; title: string; address: string };
export type ListedTab = OpenTab & { isLoading: boolean };
export type TaskNode = {
  taskId: `task:${string}`;
  title: string;
  tabCount: number;
};
export type SearchNode = { searchId: `search:${string}`; title: string };
export type InTask = { inTask?: TaskNode["taskId"] };
export type TabNode = { tabId: number; title: string } & InTask;
export type GraphNode = TaskNode | SearchNode | TabNode;
export type NodeId =
  TaskNode["taskId"] | SearchNode["searchId"] | TabNode["tabId"];
export type WithId<Id> = { taskId: Id } | { searchId: Id } | { tabId: Id };

const browserNewTabPage = /^(?!https?:)[a-z]+:\/\/newtab\/$/;

export function buildGraph(
  tabs: readonly OpenTab[],
  graphPage: string,
): TabNode[] {
  return tabsOnGraph(tabs, graphPage).map(({ id, title, address }) => ({
    tabId: id,
    title: title.trim() || address || "Untitled tab",
  }));
}

export function tabsOnGraph<T extends OpenTab>(
  tabs: readonly T[],
  graphPage: string,
): T[] {
  return tabs.filter(
    ({ address }) => address !== graphPage && !browserNewTabPage.test(address),
  );
}

export function nodeId<Id>(node: WithId<Id>): Id;
export function nodeId(node: WithId<NodeId>): NodeId;
export function nodeId<Id>(node: WithId<Id>): Id {
  if ("taskId" in node) return node.taskId;
  if ("searchId" in node) return node.searchId;
  return node.tabId;
}

export function taskOf(
  node: WithId<NodeId> & InTask,
): TaskNode["taskId"] | undefined {
  return node.inTask;
}

export function tabToSelect(node: GraphNode): number | undefined {
  if ("taskId" in node || "searchId" in node) return undefined;
  return node.tabId;
}

type BrowserTab = {
  id?: number;
  title?: string;
  url?: string;
  pendingUrl?: string;
  status?: string;
};

export function toOpenTabs(tabs: readonly BrowserTab[]): ListedTab[] {
  return tabs.flatMap(({ id, title, url, pendingUrl, status }) =>
    id === undefined
      ? []
      : [
          {
            id,
            title: title ?? "",
            address: url || (pendingUrl ?? ""),
            isLoading: status === "loading",
          },
        ],
  );
}
