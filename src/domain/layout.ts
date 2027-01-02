import { forceCollide, forceSimulation, forceX, forceY } from "d3-force";
import {
  nodeId,
  parentOf,
  taskOf,
  type GraphNode,
  type InSearch,
  type InTask,
  type NodeId,
  type WithId,
} from "./graph.ts";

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

type JoinedNode = WithId<NodeId> & InTask & InSearch;

type Circle = Point & { radius: number };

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
const taskRadiusScale = 1.7;
const titleGap = 6;
const margin = 12;
const titleHeight = 16;
const taskNameHeight = 12;
const simulationSteps = 25;
const placesPerNode = 4;
const fewestPlaces = 100;
const smallestRowGap = 0.9;
const closestPlaces = 0.75;
const spacesAroundTask = 8;

export function layOut<Node extends GraphNode>(
  nodes: readonly Node[],
  previous: readonly (Point & JoinedNode)[],
  size: Size,
): Layout<Node> {
  const grid = gridFor(spacesNeeded(nodes), size);
  const before = new Map(previous.map((point) => [nodeId(point), point]));
  const kept = nodes.map((node) => {
    const point = before.get(nodeId(node));
    return point && keepsPlace(node, point, before)
      ? toGrid(grid, point)
      : undefined;
  });
  const places = findPlaces(nodes, kept, grid.columns, grid.rows);
  const points = spreadOut(places, grid, nodes.map(isTask)).map((place) =>
    toScreen(grid, place),
  );
  return {
    nodes: nodes.map((node, index) => ({
      ...node,
      ...points[index],
      titleWidth: roomForTitle(
        { ...points[index], radius: nodeRadius(node, grid.radius) },
        points.map((point, other) => ({
          ...point,
          radius: nodeRadius(nodes[other], grid.radius),
        })),
        size.width,
        isTask(node) ? taskNameHeight : titleHeight,
      ),
    })),
    radius: grid.radius,
    titleOffset: grid.radius + titleGap,
    rowHeight: grid.cell.height * smallestRowGap,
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
    return node && taskOf(node) === taskOf(placed)
      ? [{ ...node, x, y, titleWidth }]
      : [];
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

export function nodeAt(layout: Layout, point: Point): PlacedNode | undefined {
  return layout.nodes
    .filter((node) => {
      const reach = Math.max(nodeRadius(node, layout.radius), titleHeight / 2);
      return (
        Math.abs(point.y - node.y) <= reach &&
        point.x >= node.x - reach &&
        point.x <= node.x + titleOffsetOf(node, layout) + node.titleWidth
      );
    })
    .sort((a, b) => Math.abs(point.y - a.y) - Math.abs(point.y - b.y))
    .at(0);
}

export function isOnTitle(
  layout: Layout,
  node: PlacedNode,
  point: Point,
): boolean {
  return point.x > node.x + nodeRadius(node, layout.radius);
}

export function linesToTabs({ nodes }: Layout): { from: Point; to: Point }[] {
  const byId = new Map(nodes.map((node) => [nodeId(node), node]));
  return nodes.flatMap((to) => {
    const parent = parentOf(to);
    const from = parent && byId.get(parent);
    return from ? [{ from, to }] : [];
  });
}

export function nodeRadius(node: GraphNode, radius: number): number {
  return isTask(node) ? radius * taskRadiusScale : radius;
}

export function titleOffsetOf(
  node: GraphNode,
  { radius, titleOffset }: Pick<Layout, "radius" | "titleOffset">,
): number {
  return titleOffset + nodeRadius(node, radius) - radius;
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
  hasNameBeside: readonly boolean[] = [],
): Point[] {
  const bodies = places.map((place) => ({ ...place, anchor: place }));
  const names = bodies
    .filter((_, index) => hasNameBeside[index])
    .map((owner) => {
      const place = nameBeside(owner);
      return { ...place, anchor: place, owner };
    });
  const simulation = forceSimulation([...bodies, ...names])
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
    for (const name of names) Object.assign(name, nameBeside(name.owner));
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
  nodes: readonly JoinedNode[],
  kept: readonly (Point | undefined)[],
  columns: number,
  rows: number,
): Point[] {
  const share = Math.min(
    1,
    Math.sqrt(
      (nodes.length + nodes.filter(isTask).length * spacesAroundTask) /
        (filledShare * columns * rows),
    ),
  );
  const candidates = Array.from(
    { length: fewestPlaces + kept.length * placesPerNode },
    (_, index) => ({
      x:
        columns / 2 +
        (fraction(index * 0.7548777) - 0.5) * (columns - 1) * share,
      y: rows / 2 + (fraction(index * 0.5698403) - 0.5) * (rows - 1) * share,
    }),
  );
  const distances = candidates.map(() => Infinity);
  const places = new Map<NodeId, Point>();
  const take = (node: JoinedNode, place: Point) => {
    places.set(nodeId(node), place);
    const taken = [place];
    if (isTask(node)) taken.push(nameBeside(place));
    candidates.forEach((candidate, index) => {
      distances[index] = Math.min(
        distances[index],
        ...taken.map((point) => distanceSquared(candidate, point)),
      );
    });
  };
  const findPlace = (near: Point | undefined) => {
    const free = candidates.filter(
      (_, index) => distances[index] >= closestPlaces ** 2,
    );
    return near && free.length > 0
      ? nearestPoint(free, near)
      : candidates[distances.indexOf(Math.max(...distances))];
  };

  nodes.forEach((node, index) => {
    const place = kept[index];
    if (place) take(node, place);
  });
  const tabsByTask = Map.groupBy<NodeId | undefined, JoinedNode>(nodes, taskOf);
  const tabsIn = (taskId: NodeId | undefined) => tabsByTask.get(taskId) ?? [];
  const unplaced = nodes.filter((node) => !places.has(nodeId(node)));
  for (const node of unplaced.filter((node) => !taskOf(node))) {
    const tabPlaces = tabsIn(nodeId(node)).flatMap(
      (tab) => places.get(nodeId(tab)) ?? [],
    );
    const isFirstTask = places.size === 0 && isTask(node);
    const center = { x: columns / 2, y: rows / 2 };
    take(
      node,
      findPlace(middleOf(tabPlaces) ?? (isFirstTask ? center : undefined)),
    );
  }
  const searchOrder = new Map(
    nodes.filter(isSearchNode).map((node, index) => [nodeId(node), index]),
  );
  const orderInTask = (node: JoinedNode) =>
    searchOrder.get(node.inSearch ?? nodeId(node)) ?? -1;
  const inPlacingOrder = unplaced
    .filter((node) => taskOf(node))
    .sort(
      (a, b) =>
        tabsIn(taskOf(a)).length - tabsIn(taskOf(b)).length ||
        orderInTask(a) - orderInTask(b) ||
        Number(isSearchNode(b)) - Number(isSearchNode(a)),
    );
  for (const tab of inPlacingOrder) {
    const parent = parentOf(tab);
    take(tab, findPlace(parent && places.get(parent)));
  }
  return nodes.map((node) => places.get(nodeId(node)) ?? candidates[0]);
}

function isTask(node: JoinedNode): boolean {
  return "taskId" in node;
}

function isSearchNode(node: JoinedNode): boolean {
  return "searchId" in node;
}

function spacesNeeded(nodes: readonly JoinedNode[]): number {
  return nodes.length + nodes.filter(isTask).length;
}

function nameBeside({ x, y }: Point): Point {
  return { x: x + 1, y };
}

function keepsPlace(
  node: JoinedNode,
  before: JoinedNode,
  placesBefore: ReadonlyMap<NodeId, Point>,
): boolean {
  const inTask = taskOf(node);
  return !inTask || inTask === taskOf(before) || !placesBefore.has(inTask);
}

function middleOf(points: readonly Point[]): Point | undefined {
  if (points.length === 0) return undefined;
  const sum = points.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }));
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function nearestPoint(points: readonly Point[], to: Point): Point {
  return points.reduce((nearest, point) =>
    distanceSquared(point, to) < distanceSquared(nearest, to) ? point : nearest,
  );
}

function roomForTitle(
  node: Circle,
  others: readonly Circle[],
  graphWidth: number,
  height: number,
): number {
  const start = node.x + node.radius + titleGap;
  const end = others
    .filter((other) => other.x > node.x && Math.abs(other.y - node.y) < height)
    .reduce(
      (nearest, other) => Math.min(nearest, other.x - other.radius - titleGap),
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
