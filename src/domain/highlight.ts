import type { PlacedNode } from "./layout.ts";

type Highlight = { node: PlacedNode; glow: boolean; ring: boolean };

export function highlights(
  nodes: readonly PlacedNode[],
  pointedTabId: number | undefined,
  focusedTabId: number | undefined,
  windowHasFocus: boolean,
): Highlight[] {
  return nodes
    .map((node) => ({
      node,
      glow: node.tabId === pointedTabId,
      ring: windowHasFocus && node.tabId === focusedTabId,
    }))
    .filter(({ glow, ring }) => glow || ring);
}
