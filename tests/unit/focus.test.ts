import * as fc from "fast-check";
import { expect, test } from "vitest";
import { entryNode, nextNode } from "../../src/domain/focus.ts";
import { nodeId, type NodeId } from "../../src/domain/graph.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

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

test("right doesn't skip a node that is 2 pixels lower", () => {
  const nodes = [
    { tabId: 1, x: 20, y: 39 },
    { tabId: 2, x: 200, y: 41 },
    { tabId: 3, x: 400, y: 39 },
  ];

  expect(nextNode(nodes, 1, "right", 40)).toBe(2);
});

test("right follows a line that slopes slightly", () => {
  const nodes = [
    { tabId: 3, x: 20, y: 439 },
    { tabId: 47, x: 248, y: 436 },
    { tabId: 14, x: 521, y: 433 },
    { tabId: 43, x: 795, y: 430 },
    { tabId: 7, x: 1103, y: 445 },
  ];

  const visited = [3, 47, 14, 43].map((tabId) =>
    nextNode(nodes, tabId, "right", 31),
  );

  expect(visited).toEqual([47, 14, 43, 7]);
});

test("nodes too far apart in height for one row are split at the widest gap", () => {
  const nodes = [
    { tabId: 1, x: 10, y: 10 },
    { tabId: 2, x: 200, y: 14 },
    { tabId: 3, x: 100, y: 26 },
    { tabId: 4, x: 300, y: 30 },
  ];

  const visited = [1, 2, 3, 4].map((tabId) =>
    nextNode(nodes, tabId, "right", 20),
  );

  expect(visited).toEqual([2, 3, 4, 1]);
});

test.each([
  ["just under a row lower is on the same row", 29, 3],
  ["exactly a row lower is on the next row", 30, 2],
])("a node %s", (_name, lowerY, expected) => {
  const nodes = [
    { tabId: 1, x: 50, y: 10 },
    { tabId: 2, x: 10, y: lowerY },
    { tabId: 3, x: 90, y: 10 },
  ];

  expect(nextNode(nodes, 1, "down", 20)).toBe(expected);
});

test("nodes at the same place are visited in tab order", () => {
  const nodes = [2, 1, 3].map((tabId) => ({ tabId, x: 10, y: 10 }));

  expect(nextNode(nodes, 1, "right", 20)).toBe(2);
});

test("at the same place, tab 2 comes before tab 10", () => {
  const nodes = [10, 2, 1].map((tabId) => ({ tabId, x: 10, y: 10 }));

  expect(nextNode(nodes, 1, "right", 20)).toBe(2);
});

test("an arrow from a node that is gone moves to the first node", () => {
  const rowHeight = 20;
  const nodes = nodesInRows(rowHeight, [1, 2], [3, 4]);

  for (const direction of ["left", "right", "up", "down"] as const) {
    expect(nextNode(nodes, 9, direction, rowHeight)).toBe(1);
  }
});

test("with one tab, every arrow stays on it", () => {
  const onlyNode = { tabId: 1, x: 10, y: 10 };

  for (const direction of ["left", "right", "up", "down"] as const) {
    expect(nextNode([onlyNode], 1, direction, 20)).toBe(1);
  }
});

test("with no tabs there is nowhere to move", () => {
  expect(nextNode([], 1, "right", 20)).toBeUndefined();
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

test("when the entry node's tab closes, a task nearest its old place takes over", () => {
  const tab = { tabId: 1, x: 10, y: 10 };
  const task = { taskId: "task:1", x: 20, y: 10 } as const;
  const search = { searchId: "search:1", x: 50, y: 50 } as const;
  const before = [tab, task, search];

  expect(
    entryNode([search, task], before, 1, { width: 100, height: 100 }),
  ).toBe("task:1");
});

test("a task stays the entry node while tabs close around it", () => {
  const task = { taskId: "task:1", x: 10, y: 10 } as const;
  const tab = { tabId: 1, x: 50, y: 50 };

  expect(
    entryNode([task], [task, tab], "task:1", { width: 100, height: 100 }),
  ).toBe("task:1");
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
    { plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("the right arrow visits every task, search, and tab, even in the same place", async () => {
  const at = { x: fc.nat(3), y: fc.nat(50) };
  const number = fc.nat(20);
  const anyNode = fc.oneof(
    fc.record({
      ...at,
      taskId: number.map((n) => `task:${String(n)}` as const),
    }),
    fc.record({
      ...at,
      searchId: number.map((n) => `search:${String(n)}` as const),
    }),
    fc.record({ ...at, tabId: number }),
  );
  const anyNodes = fc.uniqueArray(anyNode, {
    minLength: 1,
    maxLength: 60,
    selector: (node) => nodeId(node),
  });

  await fc.assert(
    fc.property(anyNodes, (nodes) => {
      const start = nodeId(nodes[0]);
      const reached = new Set<NodeId>([start]);
      let current: NodeId | undefined = start;
      for (let press = 1; press < nodes.length; press += 1) {
        current = nextNode<NodeId>(nodes, current ?? start, "right", 20);
        if (current !== undefined) reached.add(current);
      }

      expect(reached).toEqual(new Set(nodes.map((node) => nodeId(node))));
    }),
    { plugins: [stopSimplifyingAfterFiveSeconds] },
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
