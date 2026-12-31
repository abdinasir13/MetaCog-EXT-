import * as fc from "fast-check";
import { expect, test } from "vitest";
import { entryNode, nearestNode, nextNode } from "../../src/focus.ts";
import { failAfterFiveSeconds } from "../time-limit.ts";

test.each([
  ["right", 2],
  ["down", 3],
] as const)("%s moves to the neighbor on that side", (direction, expected) => {
  const rowHeight = 20;
  const nodes = nodesInRows(rowHeight, [1, 2], [3, 4]);

  expect(nextNode(nodes, 1, direction, rowHeight)).toBe(expected);
});

test.each([
  ["left", 3],
  ["up", 2],
] as const)("%s moves back to the neighbor", (direction, expected) => {
  const rowHeight = 20;
  const nodes = nodesInRows(rowHeight, [1, 2], [3, 4]);

  expect(nextNode(nodes, 4, direction, rowHeight)).toBe(expected);
});

test("right at the end of a row moves to the next row", () => {
  const rowHeight = 20;
  const nodes = nodesInRows(rowHeight, [1, 2], [3, 4]);

  expect(nextNode(nodes, 2, "right", rowHeight)).toBe(3);
});

test("nodes at the same place are visited in tab order", () => {
  const nodes = [2, 1, 3].map((tabId) => ({ tabId, x: 10, y: 10 }));

  expect(nextNode(nodes, 1, "right", 20)).toBe(2);
});

test("with one tab, every arrow stays on it", () => {
  const onlyNode = { tabId: 1, x: 10, y: 10 };

  for (const direction of ["left", "right", "up", "down"] as const) {
    expect(nextNode([onlyNode], 1, direction, 20)).toBe(1);
  }
});

test("with no tabs there is nowhere to move", () => {
  expect(nextNode([], 1, "right", 20)).toBeUndefined();
  expect(nearestNode([], { x: 0, y: 0 })).toBeUndefined();
});

test("the nearest node takes over from a closed one", () => {
  const left = [
    { tabId: 1, x: 10, y: 10 },
    { tabId: 2, x: 50, y: 10 },
    { tabId: 3, x: 10, y: 50 },
    { tabId: 4, x: 50, y: 50 },
  ];

  expect(nearestNode(left, { x: 48, y: 12 })).toBe(2);
});

test("the entry node stays the same while its tab is open, even after moving away", () => {
  const before = [
    { tabId: 1, x: 10, y: 10 },
    { tabId: 2, x: 50, y: 10 },
  ];
  const after = [
    { tabId: 1, x: 60, y: 60 },
    { tabId: 2, x: 50, y: 10 },
  ];

  expect(entryNode(after, before, 1, { width: 100, height: 100 })).toBe(1);
});

test("when the entry node's tab closes, the node nearest its old place takes over", () => {
  const before = [
    { tabId: 1, x: 10, y: 10 },
    { tabId: 2, x: 50, y: 10 },
    { tabId: 3, x: 10, y: 50 },
    { tabId: 4, x: 50, y: 50 },
  ];
  const after = [
    { tabId: 2, x: 55, y: 10 },
    { tabId: 3, x: 15, y: 50 },
    { tabId: 4, x: 55, y: 50 },
  ];

  expect(entryNode(after, before, 1, { width: 100, height: 100 })).toBe(3);
});

test("the first entry node is the one nearest the center", () => {
  const nodes = [
    { tabId: 1, x: 10, y: 10 },
    { tabId: 2, x: 50, y: 10 },
    { tabId: 3, x: 10, y: 50 },
    { tabId: 4, x: 50, y: 50 },
  ];

  expect(entryNode(nodes, [], undefined, { width: 90, height: 50 })).toBe(2);
});

test("with no tabs there is no entry node", () => {
  const before = [{ tabId: 1, x: 10, y: 10 }];

  expect(entryNode([], before, 1, { width: 100, height: 100 })).toBeUndefined();
});

test("the arrow keys can reach every node from any node", async () => {
  const rowHeight = 20;
  const point = fc.record({
    x: fc.integer({ min: 0, max: 1400 }),
    y: fc.integer({ min: 0, max: 700 }),
  });

  await fc.assert(
    fc.property(
      fc.array(point, { minLength: 1, maxLength: 60 }),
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
          for (const direction of ["left", "right", "up", "down"] as const) {
            const next = nextNode(nodes, tabId, direction, rowHeight);
            if (next !== undefined) waiting.push(next);
          }
        }
        expect(reached.size).toBe(nodes.length);
      },
    ),
    { plugins: [failAfterFiveSeconds] },
  );
});

function nodesInRows(rowHeight: number, ...rows: number[][]) {
  return rows.flatMap((tabIds, row) =>
    tabIds.map((tabId, column) => ({
      tabId,
      x: 10 + column * 40,
      y: (row + 0.5) * rowHeight,
    })),
  );
}
