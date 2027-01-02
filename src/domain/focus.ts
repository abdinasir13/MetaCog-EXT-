import { nodeId, type NodeId, type WithId } from "./graph.ts";
import type { Point, Size } from "./layout.ts";

export type Direction = "left" | "right" | "up" | "down";
type NodePoint<Id = NodeId> = Point & WithId<Id>;

export function nextNode<Id extends NodeId>(
  nodes: readonly NodePoint<Id>[],
  fromId: Id,
  direction: Direction,
  rowHeight: number,
): Id | undefined {
  const rows = splitIntoRows(
    [...nodes].sort((a, b) => a.y - b.y),
    rowHeight,
  ).map((row) => row.sort((a, b) => a.x - b.x || compareIds(a, b)));
  const ordered = rows.flat();
  const ids = ordered.map((node) => nodeId(node));
  const index = ids.indexOf(fromId);
  if (index === -1) return ids.at(0);
  const from = ordered[index];
  const following = ids[(index + 1) % ids.length];
  const preceding = ids[(index || ids.length) - 1];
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
  entryId: NodeId | undefined,
  size: Size,
): NodeId | undefined {
  const isEntry = (node: NodePoint) => nodeId(node) === entryId;
  if (nodes.some(isEntry)) return entryId;
  const center = { x: size.width / 2, y: size.height / 2 };
  return nearestNode(nodes, previous.find(isEntry) ?? center);
}

export function nearestNode<Id extends NodeId>(
  nodes: readonly NodePoint<Id>[],
  point: Point,
): Id | undefined {
  const distance = (node: Point) =>
    Math.hypot(node.x - point.x, node.y - point.y);
  return [...nodes]
    .sort((a, b) => distance(a) - distance(b))
    .map((node) => nodeId(node))
    .at(0);
}

function compareIds(a: NodePoint, b: NodePoint): number {
  return String(nodeId(a)).localeCompare(String(nodeId(b)), "en", {
    numeric: true,
  });
}

function splitIntoRows<At extends Point>(
  fromTopToBottom: readonly At[],
  rowHeight: number,
): At[][] {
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
