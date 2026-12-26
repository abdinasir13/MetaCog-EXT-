import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  entryNode,
  nearestNode,
  nextNode,
  type Direction,
} from "../../src/focus.ts";

const directions: Direction[] = ["left", "right", "up", "down"];
const rowHeight = 20;
const grid = [
  { tabId: 1, x: 10, y: 10 },
  { tabId: 2, x: 50, y: 10 },
  { tabId: 3, x: 10, y: 50 },
  { tabId: 4, x: 50, y: 50 },
];

test.each([
  ["right", 2],
  ["down", 3],
] as const)("%s moves to the neighbor on that side", (direction, expected) => {
  expect(nextNode(grid, 1, direction, rowHeight)).toBe(expected);
});

test.each([
  ["left", 3],
  ["up", 2],
] as const)("%s moves back to the neighbor", (direction, expected) => {
  expect(nextNode(grid, 4, direction, rowHeight)).toBe(expected);
});

test("right at the end of a row moves to the next row", () => {
  expect(nextNode(grid, 2, "right", rowHeight)).toBe(3);
});

test("nodes at the same place are visited in tab order", () => {
  const nodes = [2, 1, 3].map((tabId) => ({ tabId, x: 10, y: 10 }));

  expect(nextNode(nodes, 1, "right", rowHeight)).toBe(2);
});

test("with one tab, every arrow stays on it", () => {
  for (const direction of directions) {
    expect(nextNode([grid[0]], 1, direction, rowHeight)).toBe(1);
  }
});

test("with no tabs there is nowhere to move", () => {
  expect(nextNode([], 1, "right", rowHeight)).toBeUndefined();
  expect(nearestNode([], { x: 0, y: 0 })).toBeUndefined();
});

test("the nearest node takes over from a closed one", () => {
  expect(nearestNode(grid, { x: 48, y: 12 })).toBe(2);
});

test("the entry node stays the same while its tab is open, even after moving away", () => {
  const moved = grid.map((node) =>
    node.tabId === 1 ? { ...node, x: 60, y: 60 } : node,
  );

  expect(entryNode(moved, grid, 1, { width: 100, height: 100 })).toBe(1);
});

test("when the entry node's tab closes, the node nearest its old place takes over", () => {
  const left = grid.filter(({ tabId }) => tabId !== 1);
  const moved = left.map((node) => ({ ...node, x: node.x + 5 }));

  expect(entryNode(moved, grid, 1, { width: 100, height: 100 })).toBe(3);
});

test("the first entry node is the one nearest the center", () => {
  expect(entryNode(grid, [], undefined, { width: 90, height: 50 })).toBe(2);
});

test("with no tabs there is no entry node", () => {
  expect(entryNode([], grid, 1, { width: 100, height: 100 })).toBeUndefined();
});

test("the arrow keys can reach every node from any node", async () => {
  const point = fc.record({
    x: fc.integer({ min: 0, max: 1400 }),
    y: fc.integer({ min: 0, max: 700 }),
  });

  await fc.assert(
    fc.property(
      fc.array(point, { minLength: 1, maxLength: 60, size: "max" }),
      fc.nat(),
      (points, start) => {
        const nodes = points.map((at, tabId) => ({ ...at, tabId }));
        const reached = new Set<number>();
        const waiting = [start % nodes.length];
        for (
          let tabId = waiting.pop();
          tabId !== undefined;
          tabId = waiting.pop()
        ) {
          if (reached.has(tabId)) continue;
          reached.add(tabId);
          for (const direction of directions) {
            const next = nextNode(nodes, tabId, direction, rowHeight);
            if (next !== undefined) waiting.push(next);
          }
        }
        expect(reached.size).toBe(nodes.length);
      },
    ),
    { plugins: [fc.interruptAfterTimeLimit(5000, { failOnInterrupt: true })] },
  );
});
