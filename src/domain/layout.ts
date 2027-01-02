import { forceCollide, forceSimulation, forceX, forceY } from "d3-force";
import { nodeId, type GraphNode, type NodeId, type WithId } from "./graph.ts";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type PlacedNode<Node = GraphNode> = Node &
  Point & { titleWidth: number };
export type Layout<Node = GraphNode> = {
  nodes: PlacedNode<Node>[];
  radius: number;
  titleOffset: number;
  rowHeight: number;
};

type Grid = {
  cell: Size;
  radius: number;
  columns: number;
  rows: number;
};

const largestCell = { width: 240, height: 40 };
const filledShare = 0.7;
const largestRadius = 7.7;
const smallestRadius = 3;
const titleGap = 6;
const margin = 12;
const titleHeight = 16;
const simulationSteps = 25;
const placesPerNode = 4;
const fewestPlaces = 100;

export function layOut<Node extends GraphNode>(
  nodes: readonly Node[],
  previous: readonly (Point & WithId<NodeId>)[],
  size: Size,
): Layout<Node> {
  const grid = gridFor(nodes.length, size);
  const before = new Map(previous.map((point) => [nodeId(point), point]));
  const kept = nodes.map((node) => {
    const point = before.get(nodeId(node));
    return point && toGrid(grid, point);
  });
  const places = findPlaces(kept, grid.columns, grid.rows);
  const points = spreadOut(places, grid).map((place) => toScreen(grid, place));
  return {
    nodes: nodes.map((node, index) => ({
      ...node,
      ...points[index],
      titleWidth: roomForTitle(points[index], points, grid.radius, size.width),
    })),
    radius: grid.radius,
    titleOffset: grid.radius + titleGap,
    rowHeight: grid.cell.height,
  };
}

export function updateLayout<Node extends GraphNode>(
  layout: Layout,
  nodes: readonly Node[],
  size: Size,
): Layout<Node> {
  const byId = new Map(nodes.map((node) => [nodeId(node), node]));
  const updated = layout.nodes.flatMap((placed) => {
    const node = byId.get(nodeId(placed));
    const { x, y, titleWidth } = placed;
    return node ? [{ ...node, x, y, titleWidth }] : [];
  });
  const sameNodes =
    updated.length === nodes.length && updated.length === layout.nodes.length;
  return sameNodes
    ? { ...layout, nodes: updated }
    : layOut(nodes, layout.nodes, size);
}

export function resizeLayout<Node extends GraphNode>(
  layout: Layout,
  nodes: readonly Node[],
  from: Size,
  to: Size,
): Layout<Node> {
  const scaled = layout.nodes.map((node) => ({
    ...node,
    x: (node.x * to.width) / from.width,
    y: (node.y * to.height) / from.height,
  }));
  return layOut(nodes, scaled, to);
}

export function nodeAt(
  { nodes, radius, titleOffset }: Layout,
  point: Point,
): PlacedNode | undefined {
  const reach = Math.max(radius, titleHeight / 2);
  return nodes
    .filter(
      (node) =>
        Math.abs(point.y - node.y) <= reach &&
        point.x >= node.x - reach &&
        point.x <= node.x + titleOffset + node.titleWidth,
    )
    .sort((a, b) => Math.abs(point.y - a.y) - Math.abs(point.y - b.y))
    .at(0);
}

export function gridFor(count: number, size: Size): Grid {
  const inner = {
    width: Math.max(1, size.width - margin * 2),
    height: Math.max(1, size.height - margin * 2),
  };
  const cell = cellSize(count, inner);
  return {
    cell,
    radius: clamp(cell.height * 0.3, smallestRadius, largestRadius),
    columns: inner.width / cell.width,
    rows: inner.height / cell.height,
  };
}

export function toGrid(grid: Grid, point: Point): Point {
  return {
    x: (point.x + toCellCenter(grid)) / grid.cell.width,
    y: (point.y - margin) / grid.cell.height,
  };
}

export function toScreen(grid: Grid, place: Point): Point {
  return {
    x: place.x * grid.cell.width - toCellCenter(grid),
    y: place.y * grid.cell.height + margin,
  };
}

export function spreadOut(
  places: readonly Point[],
  { columns, rows }: Pick<Grid, "columns" | "rows">,
): Point[] {
  const bodies = places.map((place) => ({ ...place, anchor: place }));
  const simulation = forceSimulation(bodies)
    .stop()
    .force(
      "x",
      forceX<(typeof bodies)[number]>((body) => body.anchor.x),
    )
    .force(
      "y",
      forceY<(typeof bodies)[number]>((body) => body.anchor.y),
    )
    .force("apart", forceCollide(0.5).iterations(2));
  for (let step = 0; step < simulationSteps; step += 1) {
    simulation.tick();
    for (const body of bodies) {
      body.x = clamp(body.x, 0.5, columns - 0.5);
      body.y = clamp(body.y, 0.5, rows - 0.5);
    }
  }
  return bodies.map(({ x, y }) => ({ x, y }));
}

function toCellCenter({ cell, radius }: Grid): number {
  return cell.width / 2 - radius - margin;
}

function cellSize(count: number, size: Size): Size {
  const largestArea = largestCell.width * largestCell.height;
  const share = (size.width * size.height * filledShare) / Math.max(count, 1);
  const scale = Math.sqrt(Math.min(largestArea, share) / largestArea);
  return {
    width: Math.min(size.width, largestCell.width * scale),
    height: Math.min(size.height, largestCell.height * scale),
  };
}

function findPlaces(
  kept: readonly (Point | undefined)[],
  columns: number,
  rows: number,
): Point[] {
  const share = Math.min(
    1,
    Math.sqrt(kept.length / (filledShare * columns * rows)),
  );
  const candidates = Array.from(
    { length: fewestPlaces + kept.length * placesPerNode },
    (_, index) => ({
      x: columns * (0.5 + (fraction(index * 0.7548777) - 0.5) * share),
      y: rows * (0.5 + (fraction(index * 0.5698403) - 0.5) * share),
    }),
  );
  const taken = kept.filter((point) => point !== undefined);
  const distances = candidates.map((candidate) =>
    Math.min(...taken.map((point) => distanceSquared(candidate, point))),
  );

  return kept.map((point) => {
    if (point) return point;
    const freest = distances.indexOf(Math.max(...distances));
    const place = candidates[freest];
    candidates.forEach((candidate, index) => {
      distances[index] = Math.min(
        distances[index],
        distanceSquared(candidate, place),
      );
    });
    return place;
  });
}

function roomForTitle(
  node: Point,
  others: readonly Point[],
  radius: number,
  graphWidth: number,
): number {
  const start = node.x + radius + titleGap;
  const end = others
    .filter(
      (other) => other.x > node.x && Math.abs(other.y - node.y) < titleHeight,
    )
    .reduce(
      (nearest, other) => Math.min(nearest, other.x - radius - titleGap),
      graphWidth - titleGap,
    );
  return clamp(end - start, 0, largestCell.width);
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

function distanceSquared(a: Point, b: Point): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function clamp(value: number, smallest: number, largest: number): number {
  return Math.max(smallest, Math.min(largest, value));
}
