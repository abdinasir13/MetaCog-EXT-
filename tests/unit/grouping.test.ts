import * as fc from "fast-check";
import { expect, test, vi } from "vitest";
import { groupTabs, taskForTab } from "../../src/domain/grouping.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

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
  const howAlike = () => 0;

  expect(groupTabs([], howAlike, 0.5)).toEqual([]);
});

test("one tab gives one task", () => {
  const howAlike = () => 0;

  expect(groupTabs([{ id: 7 }], howAlike, 0.5)).toEqual([{ tabIds: [7] }]);
});

test("300 tabs on 12 topics give 12 tasks of 25 tabs each", () => {
  const topicOf = (tabId: number) => tabId % 12;
  const howAlike = (a: number, b: number) =>
    topicOf(a) === topicOf(b) ? 0.9 : 0.1;

  const tasks = groupTabs(tabs(300), howAlike, 0.5);

  expect(tasks).toHaveLength(12);
  tasks.forEach(({ tabIds }, topic) => {
    expect(tabIds).toHaveLength(25);
    expect(new Set(tabIds.map(topicOf))).toEqual(new Set([topic]));
  });
});

test("300 unrelated tabs give 300 tasks", () => {
  const howAlike = () => 0;

  expect(groupTabs(tabs(300), howAlike, 0.5)).toEqual(
    tabs(300).map(({ id }) => ({ tabIds: [id] })),
  );
});

test("in random sessions, every tab is in exactly one task", async () => {
  await fc.assert(
    fc.property(randomSession, ({ tabs, howAlike, closeEnough }) => {
      const tasks = groupTabs(tabs, howAlike, closeEnough);

      const grouped = tasks.flatMap(({ tabIds }) => tabIds);
      expect(grouped.toSorted((a, b) => a - b)).toEqual(
        tabs.map(({ id }) => id).toSorted((a, b) => a - b),
      );
      expect(tasks.filter(({ tabIds }) => tabIds.length === 0)).toEqual([]);
    }),
    { numRuns: 3000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("in random sessions, a tab opened by a link is in its source's task", async () => {
  await fc.assert(
    fc.property(randomSession, ({ tabs, howAlike, closeEnough }) => {
      const tasks = groupTabs(tabs, howAlike, closeEnough);

      tabs.forEach(({ id, linkedFromTabId }, index) => {
        const source = tabs
          .slice(0, index)
          .find((earlier) => earlier.id === linkedFromTabId);
        if (!source) return;
        const task = tasks.find(({ tabIds }) => tabIds.includes(id));
        expect(task?.tabIds).toContain(source.id);
      });
    }),
    { numRuns: 3000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("a tab opened by a link joins its source's task, even if another is more similar", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const tab = { id: 2, linkedFromTabId: 0 };
  const howAlike = alikeTo({ 0: 0, 1: 1 });

  expect(taskForTab(tab, tasks, howAlike, 0.5)).toBe(tasks[0]);
});

test("a chain of links stays in one task", () => {
  const chain = [
    { id: 0 },
    { id: 1, linkedFromTabId: 0 },
    { id: 2, linkedFromTabId: 1 },
  ];
  const howAlike = () => 0;

  expect(groupTabs(chain, howAlike, 0.5)).toEqual([{ tabIds: [0, 1, 2] }]);
});

test("a link from a tab in no task is grouped like any other tab", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const tab = { id: 2, linkedFromTabId: 99 };

  expect(taskForTab(tab, tasks, alikeTo({ 0: 0, 1: 0.8 }), 0.5)).toBe(tasks[1]);
  expect(taskForTab(tab, tasks, alikeTo({ 0: 0, 1: 0 }), 0.5)).toBeUndefined();
});

test.each([
  { alike: [0.6, 0.9, 0.7], joins: 1 },
  { alike: [0.9, 0.6, 0.7], joins: 0 },
  { alike: [0.6, 0.7, 0.9], joins: 2 },
])(
  "a tab this alike to three tasks, $alike, joins task $joins",
  ({ alike, joins }) => {
    const tasks = [{ tabIds: [0] }, { tabIds: [1] }, { tabIds: [2] }];
    const howAlike = alikeTo({ 0: alike[0], 1: alike[1], 2: alike[2] });

    expect(taskForTab({ id: 3 }, tasks, howAlike, 0.5)).toBe(tasks[joins]);
  },
);

test("a tab exactly at the limit joins, and one just below starts a new task", () => {
  const tasks = [{ tabIds: [0] }];

  expect(taskForTab({ id: 1 }, tasks, alikeTo({ 0: 0.5 }), 0.5)).toBe(tasks[0]);
  expect(
    taskForTab({ id: 1 }, tasks, alikeTo({ 0: 0.499 }), 0.5),
  ).toBeUndefined();
});

test("a tab whose similarity can't be measured starts a new task", () => {
  const tasks = [{ tabIds: [0] }];

  expect(
    taskForTab({ id: 1 }, tasks, alikeTo({ 0: NaN }), 0.5),
  ).toBeUndefined();
});

test.each([
  { name: "one very similar page", alike: [0.95, 0.1, 0.7], joins: 1 },
  { name: "one less similar page", alike: [0.9, 0.3, 0.55], joins: 0 },
])("$name doesn't decide for its whole task", ({ alike, joins }) => {
  const tasks = [{ tabIds: [0, 1] }, { tabIds: [2] }];
  const howAlike = alikeTo({ 0: alike[0], 1: alike[1], 2: alike[2] });

  expect(taskForTab({ id: 3 }, tasks, howAlike, 0.5)).toBe(tasks[joins]);
});

test("a tab equally similar to two tasks joins the oldest", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const howAlike = alikeTo({ 0: 0.8, 1: 0.8 });

  expect(taskForTab({ id: 2 }, tasks, howAlike, 0.5)).toBe(tasks[0]);
});

test("grouping works without Chrome, a clock, or WebAssembly", () => {
  const session = [
    { id: 0 },
    { id: 1 },
    { id: 2 },
    { id: 3, linkedFromTabId: 1 },
  ];
  const howAlike = (a: number, b: number) => (a % 2 === b % 2 ? 0.9 : 0.1);

  for (const name of ["chrome", "Date", "performance", "WebAssembly"]) {
    vi.stubGlobal(name, undefined);
  }
  try {
    expect(groupTabs(session, howAlike, 0.5)).toEqual([
      { tabIds: [0, 2] },
      { tabIds: [1, 3] },
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});

function tabs(count: number) {
  return Array.from({ length: count }, (_, id) => ({ id }));
}

function alikeTo(similarities: Partial<Record<number, number>>) {
  return (a: number, b: number): number => {
    const alike = similarities[a] ?? similarities[b];
    if (alike === undefined) {
      throw new Error(`Say how alike tabs ${String(a)} and ${String(b)} are`);
    }
    return alike;
  };
}
