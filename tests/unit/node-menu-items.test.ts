import { expect, test } from "vitest";
import type { GraphNode } from "../../src/domain/graph.ts";
import { menuOf } from "../../src/domain/node-menu-items.ts";

const graph: GraphNode[] = [
  { tabId: 1, title: "Trains", inTask: "task:trip" },
  { tabId: 2, title: "Hotels", inTask: "task:trip" },
  { tabId: 3, title: "Bikes", inTask: "task:repairs" },
  { tabId: 4, title: "Honey", inTask: "task:bees" },
  { tabId: 5, title: "Loading" },
  { taskId: "task:trip", title: "Vienna trip", tabCount: 2 },
  { taskId: "task:repairs", title: "Repairs", tabCount: 1 },
  { taskId: "task:bees", title: "Bees", tabCount: 1 },
];

test("a tab can be moved to a new task or any other task, listed by name", () => {
  expect(menuOf(graph, 2, "new")).toMatchObject({
    heading: "Move tab to",
    items: [
      {
        label: "New task",
        change: { how: "moved", tabId: 2, to: { newTaskId: "new" } },
      },
      {
        label: "Bees",
        change: { how: "moved", tabId: 2, to: { taskOfTab: 4 } },
      },
      {
        label: "Repairs",
        change: { how: "moved", tabId: 2, to: { taskOfTab: 3 } },
      },
    ],
  });
});

test("a tab that's alone in its task isn't offered a new one", () => {
  expect(menuOf(graph, 3, "new")?.items.map(({ label }) => label)).toEqual([
    "Bees",
    "Vienna trip",
  ]);
});

test("a tab that isn't grouped yet can be moved to any task", () => {
  expect(menuOf(graph, 5, "new")?.items.map(({ label }) => label)).toEqual([
    "Bees",
    "Repairs",
    "Vienna trip",
  ]);
});

test("a task can be joined with any other task, listed by name", () => {
  expect(menuOf(graph, "task:trip", "new")).toMatchObject({
    heading: "Join with",
    items: [
      { label: "Bees", change: { how: "joined", tabId: 1, otherTabId: 4 } },
      { label: "Repairs", change: { how: "joined", tabId: 1, otherTabId: 3 } },
    ],
  });
});

test("the menu of the only task, or of its only tab, says that there are no others", () => {
  const only: GraphNode[] = [
    { tabId: 3, title: "Bikes", inTask: "task:repairs" },
    { taskId: "task:repairs", title: "Repairs", tabCount: 1 },
  ];

  expect(menuOf(only, "task:repairs", "new")).toMatchObject({
    items: [],
    whenEmpty: "There are no other tasks to join with",
  });
  expect(menuOf(only, 3, "new")).toMatchObject({
    items: [],
    whenEmpty: "There are no other tasks to move this tab to",
  });
});

test("a search whose results page is open can be moved like any other tab", () => {
  const withSearch: GraphNode[] = [
    { taskId: "task:trip", title: "Vienna trip", tabCount: 2 },
    {
      searchId: "search:trains",
      title: "trains",
      address: "https://duckduckgo.com/?q=trains",
      inTask: "task:trip",
      openTabId: 1,
    },
    { tabId: 2, title: "Hotels", inTask: "task:trip" },
    { taskId: "task:bees", title: "Bees", tabCount: 1 },
    { tabId: 4, title: "Honey", inTask: "task:bees" },
  ];

  expect(menuOf(withSearch, "search:trains", "new")).toMatchObject({
    heading: "Move tab to",
    items: [
      {
        label: "New task",
        change: { how: "moved", tabId: 1, to: { newTaskId: "new" } },
      },
      {
        label: "Bees",
        change: { how: "moved", tabId: 1, to: { taskOfTab: 4 } },
      },
    ],
  });
});

test("a node that has left the graph, or a search, has no menu", () => {
  const withSearch: GraphNode[] = [
    ...graph,
    {
      searchId: "search:bees",
      title: "bees",
      address: "https://duckduckgo.com/?q=bees",
    },
  ];

  expect(menuOf(withSearch, 99, "new")).toBeUndefined();
  expect(menuOf(withSearch, "search:bees", "new")).toBeUndefined();
});
