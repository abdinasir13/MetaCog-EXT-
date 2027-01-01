import type { Point, Size } from "./layout.ts";

export type Direction = "left" | "right" | "up" | "down";
type NodePoint = Point & { tabId: number };

export function nextNode(
  nodes: readonly NodePoint[],
  fromTabId: number,
  direction: Direction,
  rowHeight: number,
): number | undefined {
  const rows = splitIntoRows(
    [...nodes].sort((a, b) => a.y - b.y),
    rowHeight,
  ).map((row) => row.sort((a, b) => a.x - b.x || a.tabId - b.tabId));
  const ordered = rows.flat();
  const index = ordered.findIndex(({ tabId }) => tabId === fromTabId);
  if (index === -1) return ordered.at(0)?.tabId;
  const from = ordered[index];
  const following = ordered[(index + 1) % ordered.length].tabId;
  const preceding = ordered[(index || ordered.length) - 1].tabId;
  const fromRow = rows.findIndex((row) => row.includes(from));

  switch (direction) {
    case "right":
      return following;
    case "left":
      return preceding;
    case "down":
      return nearestNode(rows.slice(fromRow + 1).flat(), from) ?? following;
    case "up":
      return nearestNode(rows.slice(0, fromRow).flat(), from) ?? preceding;
  }
}

export function entryNode(
  nodes: readonly NodePoint[],
  previous: readonly NodePoint[],
  entryTabId: number | undefined,
  size: Size,
): number | undefined {
  const isEntry = ({ tabId }: NodePoint) => tabId === entryTabId;
  if (nodes.some(isEntry)) return entryTabId;
  const center = { x: size.width / 2, y: size.height / 2 };
  return nearestNode(nodes, previous.find(isEntry) ?? center);
}

export function nearestNode(
  nodes: readonly NodePoint[],
  point: Point,
): number | undefined {
  const distance = (node: NodePoint) =>
    Math.hypot(node.x - point.x, node.y - point.y);
  return [...nodes].sort((a, b) => distance(a) - distance(b)).at(0)?.tabId;
}

function splitIntoRows(
  fromTopToBottom: readonly NodePoint[],
  rowHeight: number,
): NodePoint[][] {
  const nodes = [...fromTopToBottom];
  if (nodes.length < 2 || nodes[nodes.length - 1].y - nodes[0].y < rowHeight) {
    return [nodes];
  }
  const gapAbove = (index: number) => nodes[index].y - nodes[index - 1].y;
  const split = nodes.reduce(
    (widest, _node, index) =>
      index > 0 && gapAbove(index) > gapAbove(widest) ? index : widest,
    1,
  );
  return [
    ...splitIntoRows(nodes.slice(0, split), rowHeight),
    ...splitIntoRows(nodes.slice(split), rowHeight),
  ];
}
