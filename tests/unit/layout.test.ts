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
} from "../../src/layout.ts";

test("no tabs give an empty layout", () => {
  const screen = { width: 1366, height: 650 };

  expect(layOut([], [], screen).nodes).toEqual([]);
});

test("one tab is placed inside the graph", () => {
  const screen = { width: 1366, height: 650 };

  const [node] = layOut(nodes(1), [], screen).nodes;

  expect(node.x).toBeGreaterThan(0);
  expect(node.x).toBeLessThan(screen.width);
  expect(node.y).toBeGreaterThan(0);
  expect(node.y).toBeLessThan(screen.height);
});

test("every node is whole, inside the graph, and apart from the others", async () => {
  const rounding = 1e-6;
  const anySize = fc.record({
    width: fc.integer({ min: 300, max: 2600 }),
    height: fc.integer({ min: 200, max: 1400 }),
  });

  await fc.assert(
    fc.property(fc.integer({ min: 0, max: 60 }), anySize, (count, size) => {
      const { nodes: placed, radius } = layOut(nodes(count), [], size);

      expect(placed).toHaveLength(count);
      for (const { x, y } of placed) {
        expect(x).toBeGreaterThanOrEqual(radius - rounding);
        expect(x).toBeLessThanOrEqual(size.width - radius + rounding);
        expect(y).toBeGreaterThanOrEqual(radius - rounding);
        expect(y).toBeLessThanOrEqual(size.height - radius + rounding);
      }
      const overlapping = placed.filter((node, index) =>
        placed
          .slice(index + 1)
          .some(({ x, y }) => Math.hypot(node.x - x, node.y - y) < radius * 2),
      );
      expect(overlapping).toEqual([]);
    }),
    { numRuns: 50 },
  );
});

test("300 nodes don't overlap on the reference computer's screen", () => {
  const screen = { width: 1366, height: 650 };

  const { nodes: placed, radius } = layOut(nodes(300), [], screen);

  const overlapping = placed.filter((node, index) =>
    placed
      .slice(index + 1)
      .some(({ x, y }) => Math.hypot(node.x - x, node.y - y) < radius * 2),
  );
  expect(overlapping).toEqual([]);
});

test("a title never runs into another node or past the edge", () => {
  const screen = { width: 1366, height: 650 };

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
  const screen = { width: 1366, height: 650 };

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
  const screen = { width: 1366, height: 650 };

  expect(layOut(nodes(40), [], screen)).toEqual(layOut(nodes(40), [], screen));
});

test("opening or closing one tab barely moves the others", () => {
  const screen = { width: 1366, height: 650 };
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
  const screen = { width: 1366, height: 650 };
  const before = layOut(nodes(20), [], screen);
  const renamed = nodes(20).map((node) => ({ ...node, title: "Renamed" }));

  expect(updateLayout(before, renamed, screen)).toEqual({
    ...before,
    nodes: before.nodes.map((node) => ({ ...node, title: "Renamed" })),
  });
});

test("replacing a tab with another gives the new one a place", () => {
  const screen = { width: 1366, height: 650 };
  const kept = { tabId: 0, title: "Kept" };
  const closed = { tabId: 1, title: "Closed" };
  const opened = { tabId: 9, title: "Opened" };
  const before = layOut([kept, closed], [], screen);

  const after = updateLayout(before, [kept, opened], screen);

  expect(after.nodes.map(({ tabId }) => tabId)).toEqual([0, 9]);
});

test("a few tabs get the largest cells and nodes", () => {
  const { cell, radius } = gridFor(5, { width: 1366, height: 650 });

  expect(cell.width).toBeCloseTo(240);
  expect(cell.height).toBeCloseTo(40);
  expect(radius).toBe(7.7);
});

test("300 tabs get smaller cells that leave 30% of the graph free", () => {
  const { cell, radius, columns, rows } = gridFor(300, {
    width: 1366,
    height: 650,
  });

  expect(300 / (columns * rows)).toBeCloseTo(0.7);
  expect(cell.width / cell.height).toBeCloseTo(6);
  expect(radius).toBeCloseTo(cell.height * 0.3);
});

test("nodes never get smaller than a radius of 3", () => {
  expect(gridFor(3000, { width: 1366, height: 650 }).radius).toBe(3);
});

test("a graph smaller than its margins still has a whole cell", () => {
  const { cell, columns, rows } = gridFor(1, { width: 1, height: 1 });

  expect(cell.width).toBeGreaterThan(0);
  expect(cell.height).toBeGreaterThan(0);
  expect(columns).toBeGreaterThanOrEqual(1);
  expect(rows).toBeGreaterThanOrEqual(1);
});

test("the middle of the first cell puts its node against the margins", () => {
  const margin = 12;
  const grid = gridFor(300, { width: 1366, height: 650 });

  const node = toScreen(grid, { x: 0.5, y: 0.5 });

  expect(node.x).toBeCloseTo(margin + grid.radius);
  expect(node.y).toBeCloseTo(margin + grid.cell.height / 2);
});

test("a point moved to the grid and back is unchanged", () => {
  const grid = gridFor(300, { width: 1366, height: 650 });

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
  const screen = { width: 1366, height: 650 };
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
  const noSize = { width: 0, height: 0 };
  const screen = { width: 1366, height: 650 };

  expect(resizeLayout(empty, [], noSize, screen).nodes).toEqual([]);
});

test("a point on a node or its title finds that node", () => {
  const layout = layOut(nodes(30), [], { width: 1366, height: 650 });

  for (const node of layout.nodes) {
    const onTitle = { x: node.x + layout.titleOffset + 5, y: node.y };

    expect(nodeAt(layout, { x: node.x, y: node.y })).toBe(node);
    expect(nodeAt(layout, onTitle)).toBe(node);
  }
});

test("a point away from every node finds nothing", () => {
  const layout = layOut(nodes(1), [], { width: 1366, height: 650 });

  expect(nodeAt(layout, { x: 0, y: 0 })).toBeUndefined();
});

test.each([
  { size: "small", radius: 5, left: 92, right: 161, top: 92, bottom: 108 },
  { size: "large", radius: 10, left: 90, right: 166, top: 90, bottom: 110 },
])(
  "a $size node is found up to the edges of its circle and title, and no further",
  ({ radius, left, right, top, bottom }) => {
    const node = { tabId: 1, title: "Trains", x: 100, y: 100, titleWidth: 50 };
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
  const upper = { tabId: 1, title: "Upper", x: 100, y: 100, titleWidth: 50 };
  const lower = { tabId: 2, title: "Lower", x: 100, y: 110, titleWidth: 50 };

  for (const nodes of [
    [upper, lower],
    [lower, upper],
  ]) {
    const layout = { nodes, radius: 5, titleOffset: 11, rowHeight: 20 };
    expect(nodeAt(layout, { x: 100, y: 104 })).toBe(upper);
    expect(nodeAt(layout, { x: 100, y: 106 })).toBe(lower);
  }
});

function nodes(count: number) {
  return Array.from({ length: count }, (_, tabId) => ({
    tabId,
    title: `Page ${String(tabId)}`,
  }));
}
