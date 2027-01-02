import { expect, test } from "vitest";
import { updateGraph, type GraphState } from "../../src/domain/graph-state.ts";

const size = { width: 400, height: 300 };

test("nothing changes when the tabs and their titles are the same", () => {
  const state = stateWith({
    nodes: [{ tabId: 1, title: "Bike repair", x: 100, y: 100 }],
    entryTabId: 1,
  });
  const sameGraph = [{ tabId: 1, title: "Bike repair" }];

  expect(updateGraph(state, sameGraph, size, true)).toBeUndefined();
});

test("a new title is shown without moving the node or the focus", () => {
  const state = stateWith({
    nodes: [{ tabId: 1, title: "Loading", x: 100, y: 100 }],
    entryTabId: 1,
  });

  const update = updateGraph(
    state,
    [{ tabId: 1, title: "Bike repair" }],
    size,
    true,
  );

  expect(update?.state.layout.nodes).toMatchObject([
    { tabId: 1, title: "Bike repair", x: 100, y: 100 },
  ]);
  expect(update?.state.entryTabId).toBe(1);
  expect(update?.tabIdToFocus).toBeUndefined();
});

test("the first tab gets a node, which the Tab key lands on", () => {
  const state = stateWith({ nodes: [], entryTabId: undefined });

  const update = updateGraph(
    state,
    [{ tabId: 1, title: "Bike repair" }],
    size,
    false,
  );

  expect(update?.state.graph).toEqual([{ tabId: 1, title: "Bike repair" }]);
  expect(update?.state.layout.nodes).toMatchObject([
    { tabId: 1, title: "Bike repair" },
  ]);
  expect(update?.state.entryTabId).toBe(1);
  expect(update?.tabIdToFocus).toBeUndefined();
});

test.each([
  { hadFocus: true, focused: 2 },
  { hadFocus: false, focused: undefined },
])(
  "when the entry node's tab closes and focus on the graph is $hadFocus, focus goes to $focused",
  ({ hadFocus, focused }) => {
    const state = stateWith({
      nodes: [
        { tabId: 1, title: "Bike repair", x: 50, y: 50 },
        { tabId: 2, title: "Night trains", x: 60, y: 90 },
        { tabId: 3, title: "Paint colors", x: 350, y: 250 },
      ],
      entryTabId: 1,
    });
    const withoutFirst = [
      { tabId: 2, title: "Night trains" },
      { tabId: 3, title: "Paint colors" },
    ];

    const update = updateGraph(state, withoutFirst, size, hadFocus);

    expect(update?.state.entryTabId).toBe(2);
    expect(update?.tabIdToFocus).toBe(focused);
  },
);

test("when the focused tab closes, focus can go to a task", () => {
  const task = {
    taskId: "task:1",
    title: "Trip to Oslo",
    tabCount: 1,
  } as const;
  const tab = { tabId: 1, title: "Night trains" };
  const place = { x: 100, y: 100, titleWidth: 100 };
  const state: GraphState = {
    graph: [task, tab],
    layout: {
      nodes: [
        { ...task, ...place },
        { ...tab, ...place },
      ],
      radius: 5,
      titleOffset: 11,
      rowHeight: 40,
    },
    entryTabId: 1,
  };

  const update = updateGraph(state, [task], size, true);

  expect(update?.state.layout.nodes).toMatchObject([task]);
  expect(update?.state.entryTabId).toBe("task:1");
  expect(update?.tabIdToFocus).toBe("task:1");
});

test("closing another tab leaves focus where it is", () => {
  const state = stateWith({
    nodes: [
      { tabId: 1, title: "Bike repair", x: 50, y: 50 },
      { tabId: 2, title: "Night trains", x: 350, y: 250 },
    ],
    entryTabId: 1,
  });

  const update = updateGraph(
    state,
    [{ tabId: 1, title: "Bike repair" }],
    size,
    true,
  );

  expect(update?.state.entryTabId).toBe(1);
  expect(update?.tabIdToFocus).toBeUndefined();
});

test("closing the last tab leaves nothing to focus", () => {
  const state = stateWith({
    nodes: [{ tabId: 1, title: "Bike repair", x: 100, y: 100 }],
    entryTabId: 1,
  });

  const update = updateGraph(state, [], size, true);

  expect(update?.state.layout.nodes).toEqual([]);
  expect(update?.state.entryTabId).toBeUndefined();
  expect(update?.tabIdToFocus).toBeUndefined();
});

function stateWith({
  nodes,
  entryTabId,
}: {
  nodes: { tabId: number; title: string; x: number; y: number }[];
  entryTabId: number | undefined;
}): GraphState {
  return {
    graph: nodes.map(({ tabId, title }) => ({ tabId, title })),
    layout: {
      nodes: nodes.map((node) => ({ ...node, titleWidth: 100 })),
      radius: 5,
      titleOffset: 11,
      rowHeight: 40,
    },
    entryTabId,
  };
}
