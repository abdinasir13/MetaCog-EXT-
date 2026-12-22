import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  layOut,
  nodeAt,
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
