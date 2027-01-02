import { entryNode } from "./focus.ts";
import type { GraphNode, NodeId } from "./graph.ts";
import { updateLayout, type Layout, type Size } from "./layout.ts";

export type GraphState = {
  graph: readonly GraphNode[];
  layout: Layout;
  entryTabId: NodeId | undefined;
};

type GraphUpdate = { state: GraphState; tabIdToFocus: NodeId | undefined };

export function updateGraph(
  state: GraphState,
  graph: readonly GraphNode[],
  size: Size,
  hadFocus: boolean,
): GraphUpdate | undefined {
  if (JSON.stringify(graph) === JSON.stringify(state.graph)) return undefined;
  const layout = updateLayout(state.layout, graph, size);
  const entryTabId = entryNode(
    layout.nodes,
    state.layout.nodes,
    state.entryTabId,
    size,
  );
  const entryMoved = entryTabId !== state.entryTabId;
  return {
    state: { graph, layout, entryTabId },
    tabIdToFocus: hadFocus && entryMoved ? entryTabId : undefined,
  };
}
