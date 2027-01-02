import { expect, test } from "vitest";
import type { SavedPage, SavedTask } from "../../src/domain/saved-tasks.ts";
import { addTasks, savedTaskId } from "../../src/domain/task-nodes.ts";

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
