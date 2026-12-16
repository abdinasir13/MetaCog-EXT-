import type { Point } from "./layout.ts";

export type Direction = "left" | "right" | "up" | "down";
type NodePoint = Point & { tabId: number };

export function nextNode(
  nodes: readonly NodePoint[],
  fromTabId: number,
  direction: Direction,
  rowHeight: number,
): number | undefined {
  const row = (node: NodePoint) => Math.floor(node.y / rowHeight);
  const ordered = [...nodes].sort(
    (a, b) => row(a) - row(b) || a.x - b.x || a.tabId - b.tabId,
  );
  const index = ordered.findIndex(({ tabId }) => tabId === fromTabId);
  if (index === -1) return ordered.at(0)?.tabId;
  const from = ordered[index];
  const following = ordered[(index + 1) % ordered.length].tabId;
  const preceding = ordered[(index || ordered.length) - 1].tabId;

  switch (direction) {
    case "right":
      return following;
    case "left":
      return preceding;
    case "down":
      return (
        nearestNode(
          ordered.filter((node) => row(node) > row(from)),
          from,
        ) ?? following
      );
    case "up":
      return (
        nearestNode(
          ordered.filter((node) => row(node) < row(from)),
          from,
        ) ?? preceding
      );
  }
}

export function nearestNode(
  nodes: readonly NodePoint[],
  point: Point,
): number | undefined {
  const distance = (node: NodePoint) =>
    Math.hypot(node.x - point.x, node.y - point.y);
  return [...nodes].sort((a, b) => distance(a) - distance(b)).at(0)?.tabId;
}
