import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  isOnTitle,
  layOut,
  linesToTabs,
  nodeAt,
  nodeRadius,
  titleOffsetOf,
  type PlacedNode,
  type Point,
  resizeLayout,
  updateLayout,
} from "../../src/domain/layout.ts";
import { nextNode } from "../../src/domain/focus.ts";
import { nodeId, type GraphNode, type NodeId } from "../../src/domain/graph.ts";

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

test("new titles go to the right nodes when the tabs are in another order", () => {
  const screen = { width: 1366, height: 650 };
  const first = { tabId: 1, title: "Loading" };
  const second = { tabId: 2, title: "Loading" };
  const before = layOut([first, second], [], screen);

  const after = updateLayout(
    before,
    [
      { ...second, title: "Night trains" },
      { ...first, title: "Bike repair" },
    ],
    screen,
  );

  expect(after.nodes).toEqual([
    { ...before.nodes[0], title: "Bike repair" },
    { ...before.nodes[1], title: "Night trains" },
  ]);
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

test("closing most of 300 tabs makes the nodes that are left larger", () => {
  const screen = { width: 1366, height: 650 };
  const before = layOut(nodes(300), [], screen);

  const after = updateLayout(before, nodes(5), screen);

  expect(after.nodes.map(({ tabId }) => tabId)).toEqual([0, 1, 2, 3, 4]);
  expect(after.radius).toBeGreaterThan(before.radius);
});

test("a task, a search, and a tab with the same number keep their own places", () => {
  const before = [
    { tabId: 1, x: 300, y: 200 },
    { searchId: "search:1", x: 600, y: 300 },
    { taskId: "task:1", x: 900, y: 450 },
  ] as const;
  const nodes: GraphNode[] = [
    { taskId: "task:1", title: "Trip to Oslo", tabCount: 1 },
    {
      searchId: "search:1",
      title: "night trains",
      address: "https://duckduckgo.com/?q=night+trains",
    },
    { tabId: 1, title: "Night trains" },
  ];

  const layout = layOut(nodes, before, { width: 1366, height: 650 });

  expect(layout.nodes.map(({ title }) => title)).toEqual([
    "Trip to Oslo",
    "night trains",
    "Night trains",
  ]);
  expect(layout.nodes.map(({ x }) => Math.round(x))).toEqual([900, 600, 300]);
});

test("lines go from a task to its searches, and from a search to its pages, which are nearer to it than to other searches", () => {
  const task = { taskId: "task:1", title: "Trip", tabCount: 8 } as const;
  const searches = ["trains", "hotels"].map((text) => ({
    searchId: `search:${text}` as const,
    title: text,
    address: `https://duckduckgo.com/?q=${text}`,
    inTask: task.taskId,
  }));
  const pages = Array.from({ length: 8 }, (_, tabId) => ({
    tabId,
    title: `Page ${String(tabId)}`,
    inTask: task.taskId,
    inSearch: searches[tabId % 2].searchId,
  }));
  const layout = layOut<GraphNode>([...pages, ...searches, task], [], {
    width: 1366,
    height: 650,
  });
  const placeOf = (title: string) => {
    const { x, y } = layout.nodes.find((node) => node.title === title) ?? {};
    return { x: x ?? NaN, y: y ?? NaN };
  };
  const totalDistance = (from: Point[], to: Point) =>
    from.reduce((sum, { x, y }) => sum + Math.hypot(x - to.x, y - to.y), 0);

  expect(linesToTabs(layout)).toMatchObject([
    ...pages.map(({ title }, tabId) => ({
      from: placeOf(searches[tabId % 2].title),
      to: placeOf(title),
    })),
    ...searches.map(({ title }) => ({
      from: placeOf("Trip"),
      to: placeOf(title),
    })),
  ]);
  for (const [own, other] of [
    [searches[0], searches[1]],
    [searches[1], searches[0]],
  ]) {
    const ownPages = pages
      .filter(({ inSearch }) => inSearch === own.searchId)
      .map(({ title }) => placeOf(title));
    expect(totalDistance(ownPages, placeOf(own.title))).toBeLessThan(
      totalDistance(ownPages, placeOf(other.title)),
    );
  }
});

test("a task's name is beside its circle, not on it", () => {
  const layout = layOut<GraphNode>(
    [{ taskId: "task:1", title: "night trains", tabCount: 1 }],
    [],
    { width: 1366, height: 650 },
  );
  const [task] = layout.nodes;
  const edge = task.x + nodeRadius(task, layout.radius);

  expect(isOnTitle(layout, task, { x: edge, y: task.y })).toBe(false);
  expect(isOnTitle(layout, task, { x: edge + 1, y: task.y })).toBe(true);
});

test("renaming a task changes no positions", () => {
  const screen = { width: 1366, height: 650 };
  const task = {
    taskId: "task:1",
    title: "night trains",
    tabCount: 1,
  } as const;
  const tab = { tabId: 1, title: "Night trains" };
  const before = layOut<GraphNode>([task, tab], [], screen);

  const after = updateLayout<GraphNode>(
    before,
    [{ ...task, title: "Trip to Oslo" }, tab],
    screen,
  );

  expect(after.nodes).toEqual([
    { ...before.nodes[0], title: "Trip to Oslo" },
    before.nodes[1],
  ]);
});

test("a task doesn't take over the node of a tab with the same number", () => {
  const screen = { width: 1366, height: 650 };
  const before = layOut(nodes(2), [], screen);
  const withTask: GraphNode[] = [
    { tabId: 0, title: "Page 0" },
    { taskId: "task:1", title: "Trip to Oslo", tabCount: 1 },
  ];

  const after = updateLayout(before, withTask, screen);

  expect(after.nodes).toMatchObject(withTask);
  expect(after.nodes[1]).not.toHaveProperty("tabId");
});

test("a larger graph keeps tasks, searches, and tabs in the same part of it", () => {
  const screen = { width: 1000, height: 500 };
  const larger = { width: 2000, height: 1000 };
  const mixed: GraphNode[] = [
    { taskId: "task:1", title: "Trip to Oslo", tabCount: 1 },
    {
      searchId: "search:1",
      title: "night trains",
      address: "https://duckduckgo.com/?q=night+trains",
    },
    { tabId: 1, title: "Night trains" },
  ];
  const before = layOut(mixed, [], screen);

  const after = resizeLayout(before, mixed, screen, larger);

  for (const [index, { x, y }] of after.nodes.entries()) {
    expect(x / larger.width).toBeCloseTo(
      before.nodes[index].x / screen.width,
      1,
    );
    expect(y / larger.height).toBeCloseTo(
      before.nodes[index].y / screen.height,
      1,
    );
  }
});

test("a few tabs get larger nodes than 300 tabs", () => {
  const screen = { width: 1366, height: 650 };

  const few = layOut(nodes(5), [], screen);
  const many = layOut(nodes(300), [], screen);

  expect(few.radius).toBeGreaterThan(many.radius);
});

test("a few tabs stay near the center, and 300 tabs use the whole graph", () => {
  const screen = { width: 1366, height: 650 };

  const few = layOut(nodes(5), [], screen).nodes;
  const many = layOut(nodes(300), [], screen).nodes;

  for (const { x, y } of few) {
    expect(Math.abs(x - screen.width / 2)).toBeLessThan(screen.width / 4);
    expect(Math.abs(y - screen.height / 2)).toBeLessThan(screen.height / 4);
  }
  for (const [at, length] of [
    [many.map(({ x }) => x), screen.width],
    [many.map(({ y }) => y), screen.height],
  ] as const) {
    expect(Math.min(...at)).toBeLessThan(length / 10);
    expect(Math.max(...at)).toBeGreaterThan(length * 0.8);
  }
});

test("300 tabs in a small window still get nodes at least 6 pixels wide", () => {
  const { radius } = layOut(nodes(300), [], { width: 400, height: 200 });

  expect(radius * 2).toBeGreaterThanOrEqual(6);
});

test("a graph too small to show anything still gives its node a place", () => {
  const [node] = layOut(nodes(1), [], { width: 1, height: 1 }).nodes;

  expect(node.x).not.toBeNaN();
  expect(node.y).not.toBeNaN();
});

test("nodes in the same place are spread apart", () => {
  const before = [
    { tabId: 0, x: 600, y: 300 },
    { tabId: 1, x: 600, y: 300 },
  ];

  const layout = layOut(nodes(2), before, { width: 1366, height: 650 });

  const [a, b] = layout.nodes;
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(layout.radius * 2);
});

test("nodes already apart stay where they are", () => {
  const before = [
    { tabId: 0, x: 300, y: 200 },
    { tabId: 1, x: 900, y: 450 },
  ];

  const { nodes: after } = layOut(nodes(2), before, {
    width: 1366,
    height: 650,
  });

  expect(after[0].x).toBeCloseTo(300);
  expect(after[0].y).toBeCloseTo(200);
  expect(after[1].x).toBeCloseTo(900);
  expect(after[1].y).toBeCloseTo(450);
});

test("a node outside the graph is brought just inside its nearest edges", () => {
  const screen = { width: 1366, height: 650 };
  const before = [
    { tabId: 0, x: -500, y: 5000 },
    { tabId: 1, x: 5000, y: -500 },
  ];

  const { nodes: after, radius } = layOut(nodes(2), before, screen);

  const [bottomLeft, topRight] = after;
  expect(bottomLeft.x).toBeGreaterThan(radius);
  expect(bottomLeft.x).toBeLessThan(50);
  expect(bottomLeft.y).toBeGreaterThan(screen.height - 50);
  expect(bottomLeft.y).toBeLessThan(screen.height - radius);
  expect(topRight.x).toBeGreaterThan(screen.width / 2);
  expect(topRight.x).toBeLessThan(screen.width - radius);
  expect(topRight.y).toBeGreaterThan(radius);
  expect(topRight.y).toBeLessThan(50);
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

test("most tabs are closer to their own task than to any other", () => {
  const taskIds = ["task:a", "task:b", "task:c", "task:d", "task:e"] as const;
  const graph = [
    ...nodes(50).map((tab) => ({ ...tab, inTask: taskIds[tab.tabId % 5] })),
    ...taskIds.map((taskId) => ({
      taskId,
      title: "Trip to Oslo",
      tabCount: 1,
    })),
  ];

  const layout = layOut(graph, [], { width: 1366, height: 650 });

  const tasks = layout.nodes.slice(50);
  const closestToOwn = layout.nodes.slice(0, 50).filter((tab, index) => {
    const [closest] = tasks.toSorted(
      (a, b) => rowsApart(tab, a) - rowsApart(tab, b),
    );
    return closest === tasks[index % 5];
  });
  expect(closestToOwn.length).toBeGreaterThanOrEqual(35);
});

test("a tab that joins another task moves next to it", () => {
  const screen = { width: 1366, height: 650 };
  const oslo = {
    taskId: "task:a",
    title: "Trip to Oslo",
    tabCount: 1,
  } as const;
  const bike = { taskId: "task:b", title: "Bike repair", tabCount: 1 } as const;
  const stayed = [...tabsIn("task:a", [1, 2]), ...tabsIn("task:b", [3, 4])];
  const before = layOut(
    [...stayed, ...tabsIn("task:a", [5]), oslo, bike],
    [],
    screen,
  );

  const after = updateLayout(
    before,
    [...stayed, ...tabsIn("task:b", [5]), oslo, bike],
    screen,
  );

  const [moved, , newTask] = after.nodes.slice(4);
  const [notMoved, , sameTask] = before.nodes.slice(4);
  expect(rowsApart(moved, newTask)).toBeLessThan(
    rowsApart(notMoved, sameTask) / 2,
  );
  for (const [index, node] of after.nodes.entries()) {
    if (node === moved) continue;
    const old = before.nodes[index];
    expect(Math.hypot(node.x - old.x, node.y - old.y)).toBeLessThan(40);
  }
});

test("a new task is placed next to its tab, which stays where it is", () => {
  const screen = { width: 1366, height: 650 };
  const before = [
    { tabId: 1, x: 200, y: 100 },
    { tabId: 2, x: 1000, y: 500 },
  ];
  const graph = [
    { tabId: 1, title: "Night trains" },
    ...tabsIn("task:a", [2]),
    { taskId: "task:a", title: "Bike repair", tabCount: 1 } as const,
  ];

  const [other, tab, task] = layOut(graph, before, screen).nodes;

  expect(Math.hypot(tab.x - 1000, tab.y - 500)).toBeLessThan(40);
  expect(rowsApart(task, tab)).toBeLessThan(rowsApart(task, other));
});

test.each([1, 5, 27, 60])(
  "300 tabs in %d tasks leave room for every task's name, and no nodes touch",
  (taskCount) => {
    const taskId = (index: number) =>
      `task:${String(index % taskCount)}` as const;
    const graph = [
      ...nodes(300).map((tab) => ({ ...tab, inTask: taskId(tab.tabId) })),
      ...Array.from({ length: taskCount }, (_, index) => ({
        taskId: taskId(index),
        title: "Trip to Oslo",
        tabCount: 1,
      })),
    ];

    const layout = layOut(graph, [], { width: 1366, height: 650 });

    for (const task of layout.nodes.slice(300)) {
      expect(task.titleWidth).toBeGreaterThan(70);
    }
    for (const [index, node] of layout.nodes.entries()) {
      for (const other of layout.nodes.slice(index + 1)) {
        expect(Math.hypot(node.x - other.x, node.y - other.y)).toBeGreaterThan(
          nodeRadius(node, layout.radius) + nodeRadius(other, layout.radius),
        );
      }
    }
  },
);

test("a line joins each tab to its own task, and a tab in no task has none", () => {
  const graph = [
    { tabId: 1, title: "Night trains" },
    ...tabsIn("task:a", [2]),
    ...tabsIn("task:b", [3]),
    { taskId: "task:a", title: "Trip to Oslo", tabCount: 1 } as const,
    { taskId: "task:b", title: "Bike repair", tabCount: 1 } as const,
  ];
  const layout = layOut(graph, [], { width: 1366, height: 650 });

  const [, second, third, a, b] = layout.nodes;
  expect(linesToTabs(layout)).toEqual([
    { from: a, to: second },
    { from: b, to: third },
  ]);
});

test("a task's node is larger than a tab's, and is found up to its edge", () => {
  const place = { x: 100, y: 100, titleWidth: 50 };
  const task = {
    taskId: "task:a",
    title: "Trip to Oslo",
    tabCount: 1,
    ...place,
  } as const;
  const tab = { tabId: 1, title: "Night trains", ...place };
  const layout = { radius: 10, titleOffset: 16, rowHeight: 20 };
  const edge = 100 - nodeRadius(task, layout.radius);

  expect(edge).toBeLessThan(90);
  expect(nodeAt({ ...layout, nodes: [task] }, { x: edge, y: 100 })).toBe(task);
  expect(nodeAt({ ...layout, nodes: [tab] }, { x: edge, y: 100 })).toBe(
    undefined,
  );
});

test("a name starts at the edge of its node, and can be clicked up to its end", () => {
  const place = { x: 100, y: 100, titleWidth: 50 };
  const task: PlacedNode = {
    taskId: "task:a",
    title: "Trip to Oslo",
    tabCount: 1,
    ...place,
  };
  const tab: PlacedNode = { tabId: 1, title: "Night trains", ...place };

  for (const node of [task, tab]) {
    const layout = {
      nodes: [node],
      radius: 10,
      titleOffset: 16,
      rowHeight: 20,
    };
    const start = 100 + titleOffsetOf(node, layout);

    expect(start).toBe(100 + nodeRadius(node, layout.radius) + 6);
    expect(nodeAt(layout, { x: start + 49, y: 100 })).toBe(node);
    expect(nodeAt(layout, { x: start + 51, y: 100 })).toBeUndefined();
  }
});

test.each([1, 5, 27, 60, 150])(
  "with %d tasks and nothing else, every task's name has room",
  (taskCount) => {
    const tasks = Array.from({ length: taskCount }, (_, index) => ({
      taskId: `task:${String(index)}` as const,
      title: "Trip to Oslo",
      tabCount: 1,
    }));

    const layout = layOut(tasks, [], { width: 1366, height: 650 });

    expect(
      Math.min(...layout.nodes.map(({ titleWidth }) => titleWidth)),
    ).toBeGreaterThan(40);
  },
);

test("in a single column, the up arrow goes to the node just above", () => {
  const column = { width: 170, height: 600 };
  const task = {
    taskId: "task:a",
    title: "Trip to Oslo",
    tabCount: 1,
  } as const;
  let layout = layOut([...tabsIn("task:a", [1]), task], [], column);
  for (const tabIds of [
    [1, 2],
    [1, 2, 3],
    [1, 2, 3, 4],
    [1, 2, 3, 4, 5],
  ]) {
    layout = updateLayout(layout, [...tabsIn("task:a", tabIds), task], column);

    const ids = layout.nodes
      .toSorted((a, b) => a.y - b.y)
      .map((node) => nodeId<NodeId>(node));
    for (const [index, id] of ids.entries()) {
      if (index === 0) continue;
      expect(nextNode(layout.nodes, id, "up", layout.rowHeight)).toBe(
        ids[index - 1],
      );
    }
  }
});

function rowsApart(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const cellWidthInHeights = 6;
  return Math.hypot((a.x - b.x) / cellWidthInHeights, a.y - b.y);
}

function tabsIn(inTask: `task:${string}`, tabIds: number[]) {
  return tabIds.map((tabId) => ({
    tabId,
    title: `Page ${String(tabId)}`,
    inTask,
  }));
}

function nodes(count: number) {
  return Array.from({ length: count }, (_, tabId) => ({
    tabId,
    title: `Page ${String(tabId)}`,
  }));
}
