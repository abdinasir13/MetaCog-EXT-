import * as fc from "fast-check";
import { expect, test, vi } from "vitest";
import {
  groupTabs,
  taskForTab,
  type TabToGroup,
} from "../../src/domain/grouping.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

const randomSession = fc
  .record({
    tabs: fc.uniqueArray(
      fc.record({
        id: fc.nat({ max: 90 }),
        isSearch: fc.boolean(),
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

  expect(groupTabs([search(7)], howAlike, 0.5)).toEqual([{ tabIds: [7] }]);
});

test("300 searches on 12 topics give 12 tasks of 25 tabs each", () => {
  const topicOf = (tabId: number) => tabId % 12;
  const howAlike = (a: number, b: number) =>
    topicOf(a) === topicOf(b) ? 0.9 : 0.1;

  const tasks = groupTabs(searches(300), howAlike, 0.5);

  expect(tasks).toHaveLength(12);
  tasks.forEach(({ tabIds }, topic) => {
    expect(tabIds).toHaveLength(25);
    expect(new Set(tabIds.map(topicOf))).toEqual(new Set([topic]));
  });
});

test("300 unrelated searches give 300 tasks", () => {
  const howAlike = () => 0;

  expect(groupTabs(searches(300), howAlike, 0.5)).toEqual(
    searches(300).map(({ id }) => ({ tabIds: [id] })),
  );
});

test("a page that matches no task joins the task of the next tab", () => {
  const session = [search(0), page(1), search(2)];
  const howAlike = alikePairs({ "0,1": 0, "0,2": 0.9, "1,2": 0 });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([{ tabIds: [0, 2, 1] }]);
});

test("a page that matches no task starts one with the next tab, if that matches none either", () => {
  const session = [search(0), page(1), search(2)];
  const howAlike = () => 0;

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0] },
    { tabIds: [1, 2] },
  ]);
});

test("a page that matches no task stays alone until the next tab opens", () => {
  const session = [search(0), page(1)];
  const howAlike = () => 0;

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0] },
    { tabIds: [1] },
  ]);
});

test("a page that matches no task joins the task of a link opened next", () => {
  const session = [search(0), page(1), link(2, 0)];
  const howAlike = () => 0;

  expect(groupTabs(session, howAlike, 0.5)).toEqual([{ tabIds: [0, 2, 1] }]);
});

test("a search that matches no task doesn't join the task of the next tab", () => {
  const session = [search(0), search(1), page(2)];
  const howAlike = alikePairs({ "0,1": 0, "0,2": 0.9, "1,2": 0 });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0, 2] },
    { tabIds: [1] },
  ]);
});

test("a page in a task with others doesn't join the task of the next tab", () => {
  const session = [search(0), page(1), search(2)];
  const howAlike = alikePairs({ "0,1": 0.9, "0,2": 0, "1,2": 0 });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0, 1] },
    { tabIds: [2] },
  ]);
});

test("only the page opened just before a tab joins its task", () => {
  const session = [page(0), search(1), page(2), search(3)];
  const howAlike = () => 0;

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0, 1] },
    { tabIds: [2, 3] },
  ]);
});

test("a page counts toward its new task before that task is compared with others", () => {
  const session = [search(0), search(1), page(2), search(3)];
  const howAlike = alikePairs({
    "0,1": 0.4,
    "0,2": 0,
    "0,3": 0.9,
    "1,2": 0,
    "1,3": 0.6,
    "2,3": 0,
  });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0, 3, 2] },
    { tabIds: [1] },
  ]);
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
  const tab = link(2, 0);
  const howAlike = alikeTo({ 0: 0, 1: 1 });

  expect(taskForTab(tab, tasks, howAlike, 0.5)).toBe(tasks[0]);
});

test("a chain of links stays in one task", () => {
  const chain = [search(0), link(1, 0), link(2, 1)];
  const howAlike = () => 0;

  expect(groupTabs(chain, howAlike, 0.5)).toEqual([{ tabIds: [0, 1, 2] }]);
});

test("a link from a tab in no task is grouped like any other tab", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const tab = link(2, 99);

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

    expect(taskForTab(search(3), tasks, howAlike, 0.5)).toBe(tasks[joins]);
  },
);

test("a tab exactly at the limit joins, and one just below starts a new task", () => {
  const tasks = [{ tabIds: [0] }];

  expect(taskForTab(search(1), tasks, alikeTo({ 0: 0.5 }), 0.5)).toBe(tasks[0]);
  expect(
    taskForTab(search(1), tasks, alikeTo({ 0: 0.499 }), 0.5),
  ).toBeUndefined();
});

test("a tab whose similarity can't be measured starts a new task", () => {
  const tasks = [{ tabIds: [0] }];

  expect(
    taskForTab(search(1), tasks, alikeTo({ 0: NaN }), 0.5),
  ).toBeUndefined();
});

test.each([
  { name: "one very similar page", alike: [0.95, 0.1, 0.7], joins: 1 },
  { name: "one less similar page", alike: [0.9, 0.3, 0.55], joins: 0 },
])("$name doesn't decide for its whole task", ({ alike, joins }) => {
  const tasks = [{ tabIds: [0, 1] }, { tabIds: [2] }];
  const howAlike = alikeTo({ 0: alike[0], 1: alike[1], 2: alike[2] });

  expect(taskForTab(search(3), tasks, howAlike, 0.5)).toBe(tasks[joins]);
});

test("a tab equally similar to two tasks joins the oldest", () => {
  const tasks = [{ tabIds: [0] }, { tabIds: [1] }];
  const howAlike = alikeTo({ 0: 0.8, 1: 0.8 });

  expect(taskForTab(search(2), tasks, howAlike, 0.5)).toBe(tasks[0]);
});

test("two tasks become one when a later tab makes them alike", () => {
  const howAlike = alikePairs({ "0,1": 0.4, "0,2": 0.9, "1,2": 0.8 });

  expect(groupTabs(searches(2), howAlike, 0.5)).toEqual([
    { tabIds: [0] },
    { tabIds: [1] },
  ]);
  expect(groupTabs(searches(3), howAlike, 0.5)).toEqual([
    { tabIds: [0, 2, 1] },
  ]);
});

test.each([
  { name: "exactly at the limit", oldAlike: 0.2, tasks: [[0, 2, 1]] },
  { name: "just below it", oldAlike: 0.19, tasks: [[0, 2], [1]] },
])(
  "two tasks whose average is $name end up as $tasks",
  ({ oldAlike, tasks }) => {
    const howAlike = alikePairs({ "0,1": oldAlike, "0,2": 0.9, "1,2": 0.8 });

    expect(groupTabs(searches(3), howAlike, 0.5)).toEqual(
      tasks.map((tabIds) => ({ tabIds })),
    );
  },
);

test("a tab opened by a link can make two tasks join", () => {
  const session = [search(0), search(1), link(2, 1)];
  const howAlike = alikePairs({ "0,1": 0.4, "0,2": 0.9, "1,2": 0 });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([{ tabIds: [0, 1, 2] }]);
});

test("the older task keeps its place when a newer one joins it", () => {
  const session = [search(0), search(1), search(2), link(3, 2)];
  const howAlike = alikePairs({
    "0,1": 0,
    "0,2": 0.4,
    "0,3": 0.9,
    "1,2": 0,
    "1,3": 0,
    "2,3": 0,
  });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0, 2, 3] },
    { tabIds: [1] },
  ]);
});

test("a task that could join either of two others joins the more similar one", () => {
  const session = [search(0), search(1), search(2), link(3, 2)];
  const howAlike = alikePairs({
    "0,1": 0,
    "0,2": 0.4,
    "0,3": 0.7,
    "1,2": 0.4,
    "1,3": 0.9,
    "2,3": 0,
  });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([
    { tabIds: [0] },
    { tabIds: [1, 2, 3] },
  ]);
});

test("joining two tasks can make a third alike enough to join too", () => {
  const session = [search(0), search(1), search(2), link(3, 2)];
  const howAlike = alikePairs({
    "0,1": 0.4,
    "0,2": 0.4,
    "0,3": 0.9,
    "1,2": 0.4,
    "1,3": 0.8,
    "2,3": 0,
  });

  expect(groupTabs(session, howAlike, 0.5)).toEqual([{ tabIds: [0, 2, 3, 1] }]);
});

test("in random sessions, no two tasks are left alike enough to join", async () => {
  const roundingError = 1e-9;

  await fc.assert(
    fc.property(randomSession, ({ tabs, howAlike, closeEnough }) => {
      const limited = (a: number, b: number) =>
        Math.max(-1, Math.min(1, howAlike(a, b)));

      const tasks = groupTabs(tabs, limited, closeEnough);

      tasks.forEach((task, index) => {
        for (const other of tasks.slice(index + 1)) {
          const pairs = task.tabIds.flatMap((a) =>
            other.tabIds.map((b) => limited(a, b)),
          );
          const average = pairs.reduce((a, b) => a + b, 0) / pairs.length;
          expect(average >= closeEnough + roundingError).toBe(false);
        }
      });
    }),
    { numRuns: 3000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("grouping works without Chrome, a clock, or WebAssembly", () => {
  const session = [search(0), search(1), search(2), link(3, 1)];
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

function searches(count: number) {
  return Array.from({ length: count }, (_, id) => search(id));
}

function search(id: number): TabToGroup {
  return { id, isSearch: true };
}

function page(id: number): TabToGroup {
  return { id, isSearch: false };
}

function link(id: number, linkedFromTabId: number): TabToGroup {
  return { id, isSearch: false, linkedFromTabId };
}

function alikePairs(similarities: Partial<Record<string, number>>) {
  return (a: number, b: number): number => {
    const pair = [a, b].toSorted((one, other) => one - other).join();
    const alike = similarities[pair];
    if (alike === undefined) throw new Error(`Say how alike ${pair} are`);
    return alike;
  };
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
