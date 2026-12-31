import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  gridFor,
  layOut,
  nodeAt,
  resizeLayout,
  spreadOut,
  toGrid,
  toScreen,
  updateLayout,
  type PlacedNode,
} from "../../src/layout.ts";

const screen = { width: 1366, height: 650 };
const rounding = 1e-6;
const nodes = (count: number) =>
  Array.from({ length: count }, (_, tabId) => ({
    tabId,
    title: `Page ${String(tabId)}`,
  }));
const sizes = fc.record({
  width: fc.integer({ min: 300, max: 2600 }),
  height: fc.integer({ min: 200, max: 1400 }),
});

test("no tabs give an empty layout", () => {
  expect(layOut([], [], screen).nodes).toEqual([]);
});

test("one tab is placed inside the graph", () => {
  const [node] = layOut(nodes(1), [], screen).nodes;

  expect(node.x).toBeGreaterThan(0);
  expect(node.x).toBeLessThan(screen.width);
  expect(node.y).toBeGreaterThan(0);
  expect(node.y).toBeLessThan(screen.height);
});

test("every node is whole, inside the graph, and apart from the others", async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 0, max: 60 }), sizes, (count, size) => {
      const layout = layOut(nodes(count), [], size);

      expect(layout.nodes).toHaveLength(count);
      for (const node of layout.nodes) {
        expect(node.x).toBeGreaterThanOrEqual(layout.radius - rounding);
        expect(node.x).toBeLessThanOrEqual(
          size.width - layout.radius + rounding,
        );
        expect(node.y).toBeGreaterThanOrEqual(layout.radius - rounding);
        expect(node.y).toBeLessThanOrEqual(
          size.height - layout.radius + rounding,
        );
      }
      expect(overlappingPairs(layout.nodes, layout.radius)).toEqual([]);
    }),
    { numRuns: 50 },
  );
});

test("300 nodes don't overlap on the reference computer's screen", () => {
  const layout = layOut(nodes(300), [], screen);

  expect(overlappingPairs(layout.nodes, layout.radius)).toEqual([]);
});

test("a title never runs into another node or past the edge", () => {
  const layout = layOut(nodes(300), [], screen);

  for (const node of layout.nodes) {
    const end = node.x + layout.titleOffset + node.titleWidth;
    const hit = layout.nodes.filter(
      (other) =>
        node.titleWidth > 0 &&
        other.x > node.x &&
        Math.abs(other.y - node.y) < layout.radius + 6 &&
        other.x - layout.radius < end,
    );
    expect(hit).toEqual([]);
    expect(end).toBeLessThanOrEqual(screen.width);
  }
});

test("the edge leaves room for the ring around a node", () => {
  const layout = layOut(nodes(300), [], screen);
  const ringRadius = layout.radius + 4;

  for (const { x, y } of layout.nodes) {
    expect(x).toBeGreaterThan(ringRadius);
    expect(y).toBeGreaterThan(ringRadius);
    expect(screen.width - x).toBeGreaterThan(ringRadius);
    expect(screen.height - y).toBeGreaterThan(ringRadius);
  }
});

test("the same tabs always get the same layout", () => {
  expect(layOut(nodes(40), [], screen)).toEqual(layOut(nodes(40), [], screen));
});

test("opening or closing one tab barely moves the others", () => {
  const before = layOut(nodes(20), [], screen).nodes;

  for (const count of [19, 21]) {
    const after = layOut(nodes(count), before, screen).nodes;
    for (const node of after.filter(({ tabId }) => tabId < 19)) {
      const old = before[node.tabId];
      expect(Math.hypot(node.x - old.x, node.y - old.y)).toBeLessThan(40);
    }
  }
});

test("a new title changes no positions", () => {
  const before = layOut(nodes(20), [], screen);
  const renamed = nodes(20).map((node) => ({ ...node, title: "Renamed" }));

  expect(updateLayout(before, renamed, screen)).toEqual({
    ...before,
    nodes: before.nodes.map((node) => ({ ...node, title: "Renamed" })),
  });
});

test("replacing a tab with another gives the new one a place", () => {
  const before = layOut(nodes(2), [], screen);
  const after = updateLayout(
    before,
    [nodes(2)[0], { tabId: 9, title: "New" }],
    screen,
  );

  expect(after.nodes.map(({ tabId }) => tabId)).toEqual([0, 9]);
});

test("a few tabs get the largest cells and nodes", () => {
  const { cell, radius } = gridFor(5, screen);

  expect(cell.width).toBeCloseTo(240);
  expect(cell.height).toBeCloseTo(40);
  expect(radius).toBe(7.7);
});

test("300 tabs get smaller cells that leave 30% of the graph free", () => {
  const { cell, radius, columns, rows } = gridFor(300, screen);

  expect(300 / (columns * rows)).toBeCloseTo(0.7);
  expect(cell.width / cell.height).toBeCloseTo(6);
  expect(radius).toBeCloseTo(cell.height * 0.3);
});

test("nodes never get smaller than a radius of 3", () => {
  expect(gridFor(3000, screen).radius).toBe(3);
});

test("a graph smaller than its margins still has a whole cell", () => {
  const { cell, columns, rows } = gridFor(1, { width: 1, height: 1 });

  expect(cell.width).toBeGreaterThan(0);
  expect(cell.height).toBeGreaterThan(0);
  expect(columns).toBeGreaterThanOrEqual(1);
  expect(rows).toBeGreaterThanOrEqual(1);
});

test("the middle of the first cell puts its node against the margins", () => {
  const grid = gridFor(300, screen);
  const node = toScreen(grid, { x: 0.5, y: 0.5 });

  expect(node.x).toBeCloseTo(12 + grid.radius);
  expect(node.y).toBeCloseTo(12 + grid.cell.height / 2);
});

test("a point moved to the grid and back is unchanged", () => {
  const grid = gridFor(300, screen);
  const back = toScreen(grid, toGrid(grid, { x: 321, y: 123 }));

  expect(back.x).toBeCloseTo(321);
  expect(back.y).toBeCloseTo(123);
});

test("nodes in the same place are spread apart", () => {
  const place = { x: 5, y: 5 };
  const [a, b] = spreadOut([place, place], { columns: 10, rows: 10 });

  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.8);
});

test("nodes already apart stay where they are", () => {
  const places = [
    { x: 2, y: 2 },
    { x: 7, y: 6 },
  ];

  expect(spreadOut(places, { columns: 10, rows: 10 })).toEqual(places);
});

test("a node outside the grid is brought to its nearest cell", () => {
  const places = [
    { x: -4, y: 30 },
    { x: 30, y: -4 },
  ];

  expect(spreadOut(places, { columns: 10, rows: 8 })).toEqual([
    { x: 0.5, y: 7.5 },
    { x: 9.5, y: 0.5 },
  ]);
});

test.each([
  ["smaller", { width: 1000, height: 400 }],
  ["larger", { width: 2600, height: 1300 }],
])("a %s graph keeps each node in the same part of it", (_change, size) => {
  const before = layOut(nodes(5), [], screen);
  const after = resizeLayout(before, nodes(5), screen, size);

  for (const [index, node] of after.nodes.entries()) {
    const old = before.nodes[index];
    expect(node.tabId).toBe(old.tabId);
    expect(node.x / size.width).toBeCloseTo(old.x / screen.width, 1);
    expect(node.y / size.height).toBeCloseTo(old.y / screen.height, 1);
  }
});

test("the first size of an empty graph gives an empty layout", () => {
  const empty = layOut([], [], { width: 1, height: 1 });

  expect(
    resizeLayout(empty, [], { width: 0, height: 0 }, screen).nodes,
  ).toEqual([]);
});

test("a point on a node or its title finds that node", () => {
  const layout = layOut(nodes(30), [], screen);

  for (const node of layout.nodes) {
    expect(nodeAt(layout, { x: node.x, y: node.y })).toBe(node);
    expect(
      nodeAt(layout, { x: node.x + layout.titleOffset + 5, y: node.y }),
    ).toBe(node);
  }
});

test("a point away from every node finds nothing", () => {
  expect(nodeAt(layOut(nodes(1), [], screen), { x: 0, y: 0 })).toBeUndefined();
});

const placed = (tabId: number, y: number) => ({
  tabId,
  title: `Page ${String(tabId)}`,
  x: 100,
  y,
  titleWidth: 50,
});

test.each([
  ["small", 5, 92, 161, 92, 108],
  ["large", 10, 90, 166, 90, 110],
])(
  "a %s node is found up to the edges of its circle and title, and no further",
  (_size, radius, left, right, top, bottom) => {
    const node = placed(1, 100);
    const layout = {
      nodes: [node],
      radius,
      titleOffset: radius + 6,
      rowHeight: 20,
    };

    for (const x of [left, right]) {
      for (const y of [top, bottom])
        expect(nodeAt(layout, { x, y })).toBe(node);
    }
    for (const point of [
      { x: left - 1, y: 100 },
      { x: right + 1, y: 100 },
      { x: 100, y: top - 1 },
      { x: 100, y: bottom + 1 },
    ]) {
      expect(nodeAt(layout, point)).toBeUndefined();
    }
  },
);

test("where two nodes overlap, the one closest in height is found", () => {
  const upper = placed(1, 100);
  const lower = placed(2, 110);

  for (const nodes of [
    [upper, lower],
    [lower, upper],
  ]) {
    const layout = { nodes, radius: 5, titleOffset: 11, rowHeight: 20 };
    expect(nodeAt(layout, { x: 100, y: 104 })).toBe(upper);
    expect(nodeAt(layout, { x: 100, y: 106 })).toBe(lower);
  }
});

function overlappingPairs(placed: readonly PlacedNode[], radius: number) {
  return placed.flatMap((node, index) =>
    placed
      .slice(index + 1)
      .filter(
        (other) => Math.hypot(node.x - other.x, node.y - other.y) < radius * 2,
      )
      .map((other) => [node, other]),
  );
}
