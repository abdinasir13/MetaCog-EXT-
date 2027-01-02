import * as fc from "fast-check";
import { expect, test } from "vitest";
import { nodeId, parentOf, tabToSelect } from "../../src/domain/graph.ts";
import type { SavedPage, SavedTask } from "../../src/domain/saved-tasks.ts";
import { addTasks, savedTaskId } from "../../src/domain/task-nodes.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

test("each task gives one named node, and its tabs say which task they're in", () => {
  const tabNodes = [
    { tabId: 1, title: "Night trains" },
    { tabId: 2, title: "Bike repair" },
    { tabId: 3, title: "Sleeper tickets" },
  ];
  const tasks = [
    task({ id: "a", name: "Trip to Vienna", pages: [open(1), open(3)] }),
    task({ id: "b", name: "Fix the bike", pages: [open(2)] }),
  ];

  expect(addTasks(tabNodes, tasks)).toEqual([
    { tabId: 1, title: "Night trains", inTask: "task:a" },
    { tabId: 2, title: "Bike repair", inTask: "task:b" },
    { tabId: 3, title: "Sleeper tickets", inTask: "task:a" },
    { taskId: "task:a", title: "Trip to Vienna", tabCount: 2 },
    { taskId: "task:b", title: "Fix the bike", tabCount: 1 },
  ]);
});

test("a task's node leads back to the saved task", () => {
  const [node] = addTasks(
    [{ tabId: 1, title: "Night trains" }],
    [task({ id: "a", pages: [open(1)] })],
  ).filter((node) => "taskId" in node);

  expect(savedTaskId(node.taskId)).toBe("a");
});

test("a tab that isn't saved in a task yet still has its node", () => {
  const tabNodes = [{ tabId: 1, title: "Night trains" }];

  expect(addTasks(tabNodes, [])).toEqual(tabNodes);
});

test("a tab still waiting to be grouped has its own node and no task, unlike one waiting for the next tab", () => {
  const tabNodes = [
    { tabId: 1, title: "Night trains" },
    { tabId: 2, title: "Inbox" },
  ];
  const tasks = [
    task({ id: "a", pages: [open(1)], waitsFor: "grouping" }),
    task({ id: "b", name: "Inbox", pages: [open(2)], waitsFor: "next tab" }),
  ];

  expect(addTasks(tabNodes, tasks)).toEqual([
    { tabId: 1, title: "Night trains" },
    { tabId: 2, title: "Inbox", inTask: "task:b" },
    { taskId: "task:b", title: "Inbox", tabCount: 1 },
  ]);
});

test("a task whose pages are all kept isn't shown", () => {
  const tasks = [task({ id: "a", pages: [kept(), kept()] })];

  expect(addTasks([], tasks)).toEqual([]);
});

test("a task with open and kept pages is joined to its open tabs", () => {
  const tabNodes = [{ tabId: 1, title: "Night trains" }];
  const tasks = [
    task({ id: "a", name: "Trip to Vienna", pages: [kept(), open(1)] }),
  ];

  expect(addTasks(tabNodes, tasks)).toEqual([
    { tabId: 1, title: "Night trains", inTask: "task:a" },
    { taskId: "task:a", title: "Trip to Vienna", tabCount: 1 },
  ]);
});

test("a task whose saved tabs have all closed isn't shown", () => {
  const tabNodes = [{ tabId: 1, title: "Night trains" }];
  const tasks = [task({ id: "a", pages: [open(8), open(9)] })];

  expect(addTasks(tabNodes, tasks)).toEqual(tabNodes);
});

const trainSearch = "https://duckduckgo.com/?q=night+trains";
const hotelSearch = "https://duckduckgo.com/?q=hotels";

test("a search whose results page is closed has a node between its task and its pages", () => {
  const tabNodes = [
    { tabId: 1, title: "Sleeper tickets" },
    { tabId: 2, title: "Timetable" },
    { tabId: 3, title: "Inbox" },
  ];
  const pages = [
    { ...open(1), fromSearch: trainSearch },
    { ...open(2), fromSearch: trainSearch },
    open(3),
  ];

  expect(addTasks(tabNodes, [task({ id: "a", name: "Trip", pages })])).toEqual([
    {
      tabId: 1,
      title: "Sleeper tickets",
      inTask: "task:a",
      inSearch: "search:task:a:night trains",
    },
    {
      tabId: 2,
      title: "Timetable",
      inTask: "task:a",
      inSearch: "search:task:a:night trains",
    },
    { tabId: 3, title: "Inbox", inTask: "task:a" },
    {
      searchId: "search:task:a:night trains",
      title: "night trains",
      address: trainSearch,
      inTask: "task:a",
    },
    { taskId: "task:a", title: "Trip", tabCount: 3 },
  ]);
});

test("while a tab shows the results page, the search's node stands for that tab", () => {
  const tabNodes = [
    { tabId: 1, title: "Sleeper tickets" },
    { tabId: 2, title: "night trains at DuckDuckGo" },
  ];
  const pages = [
    { ...open(1), fromSearch: trainSearch },
    { ...open(2), address: trainSearch },
  ];

  expect(addTasks(tabNodes, [task({ id: "a", name: "Trip", pages })])).toEqual([
    {
      tabId: 1,
      title: "Sleeper tickets",
      inTask: "task:a",
      inSearch: "search:task:a:night trains",
    },
    {
      searchId: "search:task:a:night trains",
      title: "night trains",
      address: trainSearch,
      inTask: "task:a",
      openTabId: 2,
    },
    { taskId: "task:a", title: "Trip", tabCount: 2 },
  ]);
});

test("a second tab with the same results page has a node of its own", () => {
  const tabNodes = [
    { tabId: 1, title: "night trains at DuckDuckGo" },
    { tabId: 2, title: "night trains at DuckDuckGo" },
  ];
  const pages = [1, 2].map((id) => ({ ...open(id), address: trainSearch }));

  expect(addTasks(tabNodes, [task({ id: "a", pages })])).toMatchObject([
    { searchId: "search:task:a:night trains", openTabId: 1 },
    { tabId: 2, title: "night trains at DuckDuckGo", inTask: "task:a" },
    { taskId: "task:a", tabCount: 2 },
  ]);
});

test("the second page of results belongs to the same search", () => {
  const tabNodes = [
    { tabId: 1, title: "Sleeper tickets" },
    { tabId: 2, title: "Timetable" },
  ];
  const pages = [
    { ...open(1), fromSearch: trainSearch },
    { ...open(2), fromSearch: `${trainSearch}&s=10` },
  ];

  const nodes = addTasks(tabNodes, [task({ id: "a", pages })]);

  expect(nodes.filter((node) => "searchId" in node)).toHaveLength(1);
});

test("each search has its own node, and the same search in two tasks has one in each", () => {
  const tabNodes = [1, 2, 3].map((tabId) => ({ tabId, title: "Made-up page" }));
  const tasks = [
    task({
      id: "a",
      pages: [
        { ...open(1), fromSearch: trainSearch },
        { ...open(2), fromSearch: hotelSearch },
      ],
    }),
    task({ id: "b", pages: [{ ...open(3), fromSearch: trainSearch }] }),
  ];

  expect(
    addTasks(tabNodes, tasks).filter((node) => "searchId" in node),
  ).toMatchObject([
    { title: "night trains", inTask: "task:a" },
    { title: "hotels", inTask: "task:a" },
    { title: "night trains", inTask: "task:b" },
  ]);
});

test("a search disappears once its last page has closed, or is only kept", () => {
  const tabNodes = [{ tabId: 1, title: "Inbox" }];
  const pages = [
    open(1),
    { ...open(2), fromSearch: trainSearch },
    { ...kept(), fromSearch: trainSearch },
  ];

  expect(addTasks(tabNodes, [task({ id: "a", pages })])).toMatchObject([
    { tabId: 1 },
    { taskId: "task:a", tabCount: 1 },
  ]);
});

test("with random pages and searches, each open tab has exactly one node, and each search has a page or a tab", async () => {
  const address = fc.constantFrom(trainSearch, hotelSearch, "https://a.test/");
  const page = fc.record({
    address,
    fromSearch: fc.option(fc.constantFrom(trainSearch, hotelSearch), {
      nil: undefined,
    }),
    taskId: fc.constantFrom("a", "b"),
  });

  await fc.assert(
    fc.property(fc.array(page, { maxLength: 30 }), (pages) => {
      const tabNodes = pages.map((_, tabId) => ({ tabId, title: "Page" }));
      const tasks = ["a", "b"].map((id) =>
        task({
          id,
          pages: pages.flatMap(({ taskId, ...fields }, tabId) =>
            taskId === id ? [{ ...open(tabId), ...fields }] : [],
          ),
        }),
      );

      const nodes = addTasks(tabNodes, tasks);

      const tabIds = nodes.flatMap((node) => tabToSelect(node) ?? []);
      expect(tabIds.toSorted((a, b) => a - b)).toEqual([...pages.keys()]);
      const ids = nodes.map((node) => nodeId(node));
      expect(new Set(ids).size).toBe(ids.length);
      for (const node of nodes) {
        if ("searchId" in node && node.openTabId === undefined) {
          expect(nodes.map(parentOf)).toContain(node.searchId);
        }
        const parent = parentOf(node);
        if (parent !== undefined) expect(ids).toContain(parent);
      }
    }),
    { plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

function task(
  values: Pick<SavedTask, "id" | "pages"> & Partial<SavedTask>,
): SavedTask {
  return { name: "Made-up task", ...values };
}

function open(tabId: number): SavedPage {
  return {
    state: "open",
    tabId,
    title: "Made-up page",
    address: "https://a.test/",
  };
}

function kept(): SavedPage {
  return { state: "kept", title: "Made-up page", address: "https://a.test/" };
}
