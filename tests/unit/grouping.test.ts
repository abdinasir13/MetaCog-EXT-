import * as fc from "fast-check";
import { expect, test, vi } from "vitest";
import { groupTabs, taskForTab } from "../../src/grouping.ts";

const closeEnough = 0.5;
const manyRuns = {
  numRuns: 3000,
  plugins: [fc.interruptAfterTimeLimit(5000, { failOnInterrupt: true })],
};
const unrelated = () => 0;
const tabs = (count: number) =>
  Array.from({ length: count }, (_, id) => ({ id }));
const sameTopic =
  (topicOf: (tabId: number) => number) => (a: number, b: number) =>
    topicOf(a) === topicOf(b) ? 0.9 : 0.1;
const newestTabAlike =
  (toEarlierTabs: readonly number[]) => (a: number, b: number) =>
    toEarlierTabs[Math.min(a, b)];

const randomSession = fc
  .record({
    tabs: fc.uniqueArray(
      fc.record({
        id: fc.nat({ max: 90 }),
        linkedFromTabId: fc.option(fc.nat({ max: 90 }), { nil: undefined }),
      }),
      { selector: ({ id }) => id, maxLength: 60 },
    ),
    alike: fc.array(fc.oneof(fc.double({ min: -1, max: 1 }), fc.double()), {
      minLength: 1,
      maxLength: 60,
    }),
    closeEnough: fc.double({ min: -1, max: 1, noNaN: true }),
  })
  .map((session) => ({
    ...session,
    howAlike: (a: number, b: number) =>
      session.alike[(a * b + a + b) % session.alike.length],
  }));

test("no tabs give no tasks", () => {
  expect(groupTabs([], unrelated, closeEnough)).toEqual([]);
});

test("one tab gives one task", () => {
  expect(groupTabs([{ id: 7 }], unrelated, closeEnough)).toEqual([
    { tabIds: [7] },
  ]);
});

test("300 tabs on 12 topics give 12 tasks of 25 tabs each", () => {
  const topicOf = (tabId: number) => tabId % 12;

  const tasks = groupTabs(tabs(300), sameTopic(topicOf), closeEnough);

  expect(tasks).toHaveLength(12);
  tasks.forEach(({ tabIds }, topic) => {
    expect(tabIds).toHaveLength(25);
    expect(new Set(tabIds.map(topicOf))).toEqual(new Set([topic]));
  });
});

test("300 unrelated tabs give 300 tasks", () => {
  expect(groupTabs(tabs(300), unrelated, closeEnough)).toEqual(
    tabs(300).map(({ id }) => ({ tabIds: [id] })),
  );
});

test("in random sessions, every tab is in exactly one task", async () => {
  await fc.assert(
    fc.property(randomSession, (session) => {
      const tasks = groupTabs(
        session.tabs,
        session.howAlike,
        session.closeEnough,
      );

      const grouped = tasks.flatMap(({ tabIds }) => tabIds);
      expect(grouped.toSorted((a, b) => a - b)).toEqual(
        session.tabs.map(({ id }) => id).toSorted((a, b) => a - b),
      );
      expect(tasks.filter(({ tabIds }) => tabIds.length === 0)).toEqual([]);
    }),
    manyRuns,
  );
});

test("in random sessions, a tab opened by a link is in its source's task", async () => {
  await fc.assert(
    fc.property(randomSession, (session) => {
      const tasks = groupTabs(
        session.tabs,
        session.howAlike,
        session.closeEnough,
      );

      session.tabs.forEach(({ id, linkedFromTabId }, index) => {
        const source = session.tabs
          .slice(0, index)
          .find((earlier) => earlier.id === linkedFromTabId);
        if (!source) return;
        const task = tasks.find(({ tabIds }) => tabIds.includes(id));
        expect(task?.tabIds).toContain(source.id);
      });
    }),
    manyRuns,
  );
});

test("a tab opened by a link joins its source's task, even if another is more similar", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const tab = { id: 2, linkedFromTabId: 0 };

  expect(taskForTab(tab, tasks, newestTabAlike([0, 1]), closeEnough)).toBe(
    tasks[0],
  );
});

test("a chain of links stays in one task", () => {
  const chain = [
    { id: 0 },
    { id: 1, linkedFromTabId: 0 },
    { id: 2, linkedFromTabId: 1 },
  ];

  expect(groupTabs(chain, unrelated, closeEnough)).toEqual([
    { tabIds: [0, 1, 2] },
  ]);
});

test("a link from a tab in no task is grouped like any other tab", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const tab = { id: 2, linkedFromTabId: 99 };

  expect(taskForTab(tab, tasks, newestTabAlike([0, 0.8]), closeEnough)).toBe(
    tasks[1],
  );
  expect(
    taskForTab(tab, tasks, newestTabAlike([0, 0]), closeEnough),
  ).toBeUndefined();
});

test.each([
  { alike: [0.6, 0.9, 0.7], joins: 1 },
  { alike: [0.9, 0.6, 0.7], joins: 0 },
  { alike: [0.6, 0.7, 0.9], joins: 2 },
])("a tab this alike to three tasks, $alike, joins task $joins", (example) => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }, { tabIds: [2] }];

  expect(
    taskForTab({ id: 3 }, tasks, newestTabAlike(example.alike), closeEnough),
  ).toBe(tasks[example.joins]);
});

test("a tab exactly at the limit joins, and one just below starts a new task", () => {
  const tasks = [{ tabIds: [0] }];

  expect(taskForTab({ id: 1 }, tasks, newestTabAlike([0.5]), closeEnough)).toBe(
    tasks[0],
  );
  expect(
    taskForTab({ id: 1 }, tasks, newestTabAlike([0.499]), closeEnough),
  ).toBeUndefined();
});

test("a tab whose similarity can't be measured starts a new task", () => {
  const tasks = [{ tabIds: [0] }];

  expect(
    taskForTab({ id: 1 }, tasks, newestTabAlike([NaN]), closeEnough),
  ).toBeUndefined();
});

test.each([
  { name: "one very similar page", alike: [0.95, 0.1, 0.7], joins: 1 },
  { name: "one less similar page", alike: [0.9, 0.3, 0.55], joins: 0 },
])("$name doesn't decide for its whole task", ({ alike, joins }) => {
  const tasks = [{ tabIds: [0, 1] }, { tabIds: [2] }];

  expect(taskForTab({ id: 3 }, tasks, newestTabAlike(alike), closeEnough)).toBe(
    tasks[joins],
  );
});

test("a tab equally similar to two tasks joins the oldest", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];

  expect(
    taskForTab({ id: 2 }, tasks, newestTabAlike([0.8, 0.8]), closeEnough),
  ).toBe(tasks[0]);
});

test("grouping works without Chrome, a clock, or WebAssembly", () => {
  const session = [
    { id: 0 },
    { id: 1 },
    { id: 2 },
    { id: 3, linkedFromTabId: 1 },
  ];
  const howAlike = sameTopic((tabId) => tabId % 2);

  for (const name of ["chrome", "Date", "performance", "WebAssembly"]) {
    vi.stubGlobal(name, undefined);
  }
  try {
    expect(groupTabs(session, howAlike, closeEnough)).toEqual([
      { tabIds: [0, 2] },
      { tabIds: [1, 3] },
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});
