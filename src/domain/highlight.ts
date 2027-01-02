import { nodeId, type NodeId } from "./graph.ts";
import type { PlacedNode } from "./layout.ts";

type Highlight = { node: PlacedNode; glow: boolean; ring: boolean };

export function highlights(
  nodes: readonly PlacedNode[],
  pointedId: NodeId | undefined,
  focusedId: NodeId | undefined,
  windowHasFocus: boolean,
): Highlight[] {
  return nodes
    .map((node) => ({
      node,
      glow: nodeId(node) === pointedId,
      ring: windowHasFocus && nodeId(node) === focusedId,
    }))
    .filter(({ glow, ring }) => glow || ring);
}
