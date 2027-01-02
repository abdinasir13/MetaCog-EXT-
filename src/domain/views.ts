import { updateGraph, type GraphState } from "./graph-state.ts";
import {
  nodeId,
  taskOf,
  type GraphNode,
  type NodeId,
  type TaskNode,
} from "./graph.ts";
import { layOut, resizeLayout, type Size } from "./layout.ts";

type TaskId = TaskNode["taskId"];

export type Views = {
  graph: readonly GraphNode[];
  size: Size;
  overview: GraphState;
  opened: { taskId: TaskId; view: GraphState } | undefined;
};

type ViewsUpdate = { views: Views; idToFocus: NodeId | undefined };

export function startViews(size: Size): Views {
  return {
    graph: [],
    size,
    overview: {
      graph: [],
      layout: layOut([], [], size),
      entryTabId: undefined,
    },
    opened: undefined,
  };
}

export function shownView({ overview, opened }: Views): GraphState {
  return opened?.view ?? overview;
}

export function updateViews(
  views: Views,
  graph: readonly GraphNode[],
  hadFocus: boolean,
): ViewsUpdate {
  const { size, opened } = views;
  const overviewUpdate = updateGraph(
    views.overview,
    nodesInOverview(graph),
    size,
    hadFocus,
  );
  const overview = overviewUpdate?.state ?? views.overview;
  if (!opened) {
    return {
      views: { ...views, graph, overview },
      idToFocus: overviewUpdate?.tabIdToFocus,
    };
  }
  if (!graph.some((node) => nodeId(node) === opened.taskId)) {
    return leaveTask({ ...views, graph, overview }, hadFocus);
  }
  const { taskId } = opened;
  const update = updateGraph(
    opened.view,
    nodesInTask(graph, taskId),
    size,
    hadFocus,
  );
  const view = update?.state ?? opened.view;
  return {
    views: { ...views, graph, overview, opened: { taskId, view } },
    idToFocus: update?.tabIdToFocus,
  };
}

export function openTask(views: Views, taskId: TaskId): Views {
  const { graph, size } = views;
  const nodes = nodesInTask(graph, taskId);
  const view = {
    graph: nodes,
    layout: layOut(nodes, [], size),
    entryTabId: taskId,
  };
  const overview = { ...views.overview, entryTabId: taskId };
  return { ...views, overview, opened: { taskId, view } };
}

export function leaveTask(views: Views, hadFocus: boolean): ViewsUpdate {
  return {
    views: { ...views, opened: undefined },
    idToFocus: hadFocus ? views.overview.entryTabId : undefined,
  };
}

export function resizeViews(views: Views, size: Size): Views {
  const resize = (view: GraphState): GraphState => ({
    ...view,
    layout: resizeLayout(view.layout, view.graph, views.size, size),
  });
  const { overview, opened } = views;
  return {
    ...views,
    size,
    overview: resize(overview),
    opened: opened && { ...opened, view: resize(opened.view) },
  };
}

export function enterNode(views: Views, entryTabId: NodeId | undefined): Views {
  const { overview, opened } = views;
  return opened
    ? { ...views, opened: { ...opened, view: { ...opened.view, entryTabId } } }
    : { ...views, overview: { ...overview, entryTabId } };
}

function nodesInOverview(graph: readonly GraphNode[]): GraphNode[] {
  return graph.filter((node) => taskOf(node) === undefined);
}

function nodesInTask(graph: readonly GraphNode[], taskId: TaskId): GraphNode[] {
  return graph.filter(
    (node) => nodeId(node) === taskId || taskOf(node) === taskId,
  );
}
