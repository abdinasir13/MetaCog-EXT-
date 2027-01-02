import * as fc from "fast-check";
import { expect, test } from "vitest";
import type { ListedTab } from "../../src/domain/graph.ts";
import { groupTabs } from "../../src/domain/grouping.ts";
import {
  groupTab,
  placeTabs,
  tabsReadyToGroup,
} from "../../src/domain/live-grouping.ts";
import { joinTasks, moveTab } from "../../src/domain/moving.ts";
import {
  openTabIds,
  removeTabs,
  type SavedPage,
  type SavedTask,
} from "../../src/domain/saved-tasks.ts";
import { searchText } from "../../src/domain/search.ts";
import { alikePairs } from "../alike-pairs.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

const nothingAlike = () => 0;

test("a new tab starts a task that waits for grouping, even without a title", () => {
  const trains = tab(7, { title: "", address: "https://rail.example/" });

  expect(placeTabs([], [trains], () => "new")).toEqual([
    {
      id: "new",
      name: "https://rail.example/",
      pages: [openPage(trains)],
      waitsFor: "grouping",
    },
  ]);
});

test("a tab keeps the task it has when the same change is reported twice", () => {
  const tabs = [tab(7), tab(8)];
  const once = placeTabs([], tabs, countedIds());

  const twice = placeTabs(once, tabs, () => "another");

  expect(twice).toEqual(once);
});

test("a reopened tab returns to its task instead of starting one", () => {
  const rail = { title: "Trains", address: "https://rail.example/" };
  const holiday = task("holiday", [{ state: "kept", ...rail }]);

  expect(placeTabs([holiday], [tab(7, rail)], () => "new")).toEqual([
    { ...holiday, pages: [openPage(tab(7, rail))] },
  ]);
});

test("a tab whose address was still empty returns to its task once the address is known", () => {
  const rail = { title: "Trains", address: "https://rail.example/" };
  const holiday = task("holiday", [{ state: "kept", ...rail }]);
  const opening = tab(7, { title: "", address: "" });
  const before = placeTabs([holiday], [opening], () => "new");
  expect(before.map(({ id }) => id)).toEqual(["holiday", "new"]);

  const after = placeTabs(before, [tab(7, rail)], () => "another");

  expect(after).toEqual([{ ...holiday, pages: [openPage(tab(7, rail))] }]);
});

test.each([
  ["a loaded page", {}, true],
  ["a loading page", { isLoading: true }, false],
  [
    "a loading search",
    { isLoading: true, address: "https://www.google.com/search?q=trains" },
    true,
  ],
  ["a blank page", { address: "about:blank" }, false],
  ["a page without an address", { address: "" }, false],
])("%s is ready to group: %j gives %s", (_, fields, isReady) => {
  const opened = tab(7, fields);
  const tasks = placeTabs([], [opened], () => "new");

  expect(tabsReadyToGroup(tasks, [opened])).toEqual(isReady ? [opened] : []);
});

test("a tab that's already grouped isn't grouped again when its page reloads", () => {
  const trains = tab(7);

  expect(
    tabsReadyToGroup([task("holiday", [openPage(trains)])], [trains]),
  ).toEqual([]);
});

test("a tab joins the task it's like, with that task's id and kept pages", () => {
  const kept: SavedPage = { state: "kept", title: "Hotels", address: "h:" };
  const holiday = task("holiday", [openPage(tab(1)), kept]);
  const tabs = [tab(1), tab(2)];
  const placed = placeTabs([holiday], tabs, () => "new");

  const tasks = groupTab(tabs[1], placed, tabs, () => 0.9, 0.5);

  expect(tasks).toEqual([
    {
      id: "holiday",
      name: "Page 1",
      pages: [openPage(tab(1)), kept, openPage(tab(2))],
    },
  ]);
});

test("a tab doesn't join a task with only kept pages, however alike", () => {
  const holiday = task("holiday", [
    { state: "kept", title: "Hotels", address: "h:" },
  ]);
  const placed = placeTabs([holiday], [tab(1)], () => "new");

  const tasks = groupTab(tab(1), placed, [tab(1)], () => 1, 0.5);

  expect(tasks.map(({ id }) => id)).toEqual(["holiday", "new"]);
});

test("a tab doesn't join a tab that's still waiting for grouping", () => {
  const tabs = [tab(1, { isLoading: true }), tab(2)];
  const placed = placeTabs([], tabs, countedIds());

  const tasks = groupTab(tabs[1], placed, tabs, () => 1, 0.5);

  expect(tasks.map(openTabIds)).toEqual([[1], [2]]);
});

test("a tab can make two tasks join, and the older one's id stays", () => {
  const older = task("older", [openPage(tab(1))]);
  const other = task("other", [openPage(tab(2))]);
  const newer = task("newer", [openPage(tab(3))]);
  const tabs = [tab(1), tab(2), tab(3), tab(4)];
  const placed = placeTabs([older, other, newer], tabs, () => "new");
  const howAlike = alikePairs({
    "1,2": 0,
    "1,3": 0.4,
    "1,4": 0.8,
    "2,3": 0,
    "2,4": 0,
    "3,4": 0.9,
  });

  const tasks = groupTab(tabs[3], placed, tabs, howAlike, 0.5);

  expect(tasks.map((task) => [task.id, openTabIds(task)])).toEqual([
    ["older", [1, 3, 4]],
    ["other", [2]],
  ]);
});

test("a page that matches nothing joins the next tab's task, even if that opens much later", () => {
  const first = tab(1);
  const alone = groupTab(
    first,
    placeTabs([], [first], () => "first"),
    [first],
    nothingAlike,
    0.5,
  );
  const saved: unknown = JSON.parse(JSON.stringify(alone));
  expect(saved).toEqual(alone);
  const tabs = [first, tab(2)];

  const tasks = groupTab(
    tabs[1],
    placeTabs(alone, tabs, () => "second"),
    tabs,
    nothingAlike,
    0.5,
  );

  expect(tasks.map(openTabIds)).toEqual([[1, 2]]);
  expect(tasks[0]).not.toHaveProperty("waitsFor");
});

test("a page that matched nothing doesn't join the next tab's task once it shows a search", () => {
  const search = tab(1, { address: "https://duckduckgo.com/?q=trains" });
  const alone: SavedTask = {
    ...task("alone", [openPage(search)]),
    waitsFor: "next tab",
  };
  const tabs = [search, tab(2)];
  const placed = placeTabs([alone], tabs, () => "new");

  const tasks = groupTab(tabs[1], placed, tabs, nothingAlike, 0.5);

  expect(tasks.map(openTabIds)).toEqual([[1], [2]]);
});

test("a slow tab joins a tab that opened later but was grouped first, and that task's id stays", () => {
  const slow = tab(1, { isLoading: true });
  const tabs = [slow, tab(2)];
  const opened = placeTabs([], tabs, countedIds());
  const firstGrouped = groupTab(tabs[1], opened, tabs, nothingAlike, 0.5);
  expect(firstGrouped.map(({ id }) => id)).toEqual(["new 1", "new 2"]);
  const loaded = [tab(1), tab(2)];
  const placed = placeTabs(firstGrouped, loaded, () => "another");

  const tasks = groupTab(loaded[0], placed, loaded, () => 0.9, 0.5);

  expect(tasks.map(({ id }) => id)).toEqual(["new 2"]);
});

test("a task takes the name of its page that's most like the others", () => {
  const holiday = task("holiday", [openPage(tab(1)), openPage(tab(2))]);
  const tabs = [tab(1), tab(2), tab(3)];
  const placed = placeTabs([holiday], tabs, () => "new");
  const howAlike = alikePairs({ "1,2": 0.6, "1,3": 0.6, "2,3": 0.9 });

  const tasks = groupTab(tabs[2], placed, tabs, howAlike, 0.5);

  expect(tasks.map(({ name }) => name)).toEqual(["Page 2"]);
});

test("in random sessions, grouping tabs one at a time gives the same tasks as grouping them together", async () => {
  await fc.assert(
    fc.property(
      fc.array(fc.boolean(), { maxLength: 25 }),
      fc.array(fc.integer({ min: -4, max: 4 }), {
        minLength: 1,
        maxLength: 60,
      }),
      (searches, quarters) => {
        const tabs = searches.map((isSearch, id) =>
          tab(
            id,
            isSearch
              ? { address: `https://duckduckgo.com/?q=${String(id)}` }
              : {},
          ),
        );
        const howAlike = (a: number, b: number) =>
          quarters[(a * b + a + b) % quarters.length] / 4;

        const live = tabs.reduce<SavedTask[]>((tasks, opened, index) => {
          const open = tabs.slice(0, index + 1);
          const placed = placeTabs(tasks, open, () => String(opened.id));
          return groupTab(opened, placed, open, howAlike, 0.3);
        }, []);

        const together = groupTabs(
          tabs.map(({ id, address }) => ({
            id,
            isSearch: searchText(address) !== undefined,
          })),
          howAlike,
          0.3,
        );
        expect(live.map(sortedTabIds)).toEqual(
          together.map(({ tabIds }) => tabIds.toSorted((a, b) => a - b)),
        );
      },
    ),
    { numRuns: 1000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("with random events that repeat or come out of order, every open tab is in exactly one task", async () => {
  const randomEvent = fc.record({
    id: fc.nat({ max: 8 }),
    change: fc.constantFrom(
      "opens",
      "loads",
      "blanks",
      "closes",
      "replaced",
      "replaced late",
    ),
    site: fc.nat({ max: 3 }),
  });
  await fc.assert(
    fc.property(
      fc.array(randomEvent, { maxLength: 40 }),
      fc.array(fc.double({ min: -1, max: 1, noNaN: true }), {
        minLength: 1,
        maxLength: 20,
      }),
      (events, alike) => {
        const howAlike = (a: number, b: number) =>
          alike[(a * b + a + b) % alike.length];
        const newTaskId = countedIds();
        const open = new Map<number, ListedTab>();
        let tasks: SavedTask[] = [];
        for (const { id, change, site } of events) {
          const address = `https://site-${String(site)}.example/`;
          if (change === "opens") {
            open.set(id, tab(id, { address, isLoading: true }));
          }
          if (change === "loads") open.set(id, tab(id, { address }));
          if (change === "blanks") {
            open.set(id, tab(id, { address: "about:blank" }));
          }
          if (change === "closes") {
            open.delete(id);
            tasks = removeTabs(tasks, new Map([[id, { how: "closed" }]]));
          }
          const replaced = open.get(id);
          const newTabId = id + 20;
          if (
            (change === "replaced" || change === "replaced late") &&
            replaced &&
            !open.has(newTabId)
          ) {
            open.delete(id);
            open.set(newTabId, { ...replaced, id: newTabId });
            if (change === "replaced late") {
              tasks = placeTabs(tasks, [...open.values()], newTaskId);
            }
            tasks = removeTabs(
              tasks,
              new Map([[id, { how: "replaced", newTabId }]]),
            );
          }
          const tabs = [...open.values()];
          tasks = placeTabs(tasks, tabs, newTaskId);
          for (const ready of tabsReadyToGroup(tasks, tabs)) {
            tasks = groupTab(ready, tasks, tabs, howAlike, 0.3);
          }

          expect(tasks.flatMap(openTabIds).toSorted((a, b) => a - b)).toEqual(
            [...open.keys()].toSorted((a, b) => a - b),
          );
          const ids = tasks.map((task) => task.id);
          expect(new Set(ids).size).toBe(ids.length);
          expect(tabsReadyToGroup(tasks, tabs)).toEqual([]);
        }
      },
    ),
    { numRuns: 1000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("a task keeps the name someone typed when a tab joins it", () => {
  const [old, added] = [tab(7), tab(8)];
  const named = { ...task("trip", [openPage(old)]), ...typed("Oslo") };
  const tasks = placeTabs([named], [old, added], () => "new");

  const grouped = groupTab(added, tasks, [old, added], () => 1, 0.5);

  expect(grouped).toEqual([
    { ...named, pages: [openPage(old), openPage(added)] },
  ]);
});

test.each([
  ["older", typed("Oslo"), {}],
  ["newer", {}, typed("Oslo")],
])(
  "when two tasks join, a name typed for the %s one stays",
  (_, older, newer) => {
    const tabs = [tab(7), tab(8), tab(9)];
    const tasks = placeTabs(
      [
        { ...task("a", [openPage(tabs[0])]), ...older },
        { ...task("b", [openPage(tabs[1])]), ...newer },
      ],
      tabs,
      () => "new",
    );

    const grouped = groupTab(tabs[2], tasks, tabs, () => 1, 0.5);

    expect(grouped).toMatchObject([{ id: "a", ...typed("Oslo") }]);
    expect(grouped.map(sortedTabIds)).toEqual([[7, 8, 9]]);
  },
);

test("two tasks with typed names never join on their own", () => {
  const tabs = [tab(7), tab(8), tab(9)];
  const tasks = placeTabs(
    [
      { ...task("a", [openPage(tabs[0])]), ...typed("Oslo") },
      { ...task("b", [openPage(tabs[1])]), ...typed("Rome") },
    ],
    tabs,
    () => "new",
  );

  const grouped = groupTab(tabs[2], tasks, tabs, () => 1, 0.5);

  expect(grouped.map(({ name }) => name)).toEqual(["Oslo", "Rome"]);
  expect(grouped.map(sortedTabIds)).toEqual([[7, 9], [8]]);
});

test("a renamed page that matched nothing stays out of another renamed task, and stops waiting", () => {
  const tabs = [tab(7), tab(8), tab(9), tab(10)];
  const alike = (a: number, b: number) =>
    [a, b].every((id) => id === 7 || id === 9) ? 1 : 0;
  const tasks = placeTabs(
    [
      { ...task("a", [openPage(tabs[0])]), ...typed("Oslo") },
      {
        ...task("b", [openPage(tabs[1])]),
        ...typed("Rome"),
        waitsFor: "next tab",
      },
    ],
    tabs,
    countedIds(),
  );

  const afterNext = groupTab(tabs[2], tasks, tabs, alike, 0.5);
  const afterAnother = groupTab(tabs[3], afterNext, tabs, alike, 0.5);

  expect(afterNext.slice(0, 2).map(sortedTabIds)).toEqual([[7, 9], [8]]);
  expect(afterAnother.map(sortedTabIds)).toEqual([[7, 9], [8], [10]]);
});

test("two tasks a user separated never join on their own, and a third task that joins one stays apart from the other", () => {
  const tabs = [tab(7), tab(8), tab(9), tab(10)];
  const alike = (a: number, b: number) => (Math.min(a, b) === 7 ? 0.9 : 1);
  const separated = moveTab(
    [task("a", [openPage(tabs[0]), openPage(tabs[1])])],
    8,
    { newTaskId: "b" },
  );

  const tasks = tabs.slice(2).reduce((grouped, opened) => {
    const placed = placeTabs(grouped, tabs, countedIds());
    return groupTab(opened, placed, tabs, alike, 0.5);
  }, separated);

  expect(tasks.map(({ id }) => id)).toEqual(["a", "b"]);
  expect(tasks.flatMap(openTabIds).toSorted((a, b) => a - b)).toEqual([
    7, 8, 9, 10,
  ]);
});

test("a tab the user moved before its turn to be grouped stays where it was put", () => {
  const tabs = [tab(7), tab(8), tab(9)];
  const tasks = placeTabs(
    [task("a", [openPage(tabs[0])]), task("b", [openPage(tabs[1])])],
    tabs,
    () => "new",
  );
  const likeTheOther = (a: number, b: number) => (a + b === 16 ? 1 : 0);

  const moved = moveTab(tasks, 9, { taskOfTab: 8 });

  expect(groupTab(tabs[2], moved, tabs, likeTheOther, 0.5)).toEqual(moved);
  expect(moved.map(sortedTabIds)).toEqual([[7], [8, 9]]);
});

test("with random moves and joins, grouping never reunites tabs the user separated, and never splits a task", async () => {
  const randomEvent = fc.record({
    change: fc.constantFrom("opens", "closes", "moves", "splits", "joins"),
    id: fc.nat({ max: 8 }),
    other: fc.nat({ max: 8 }),
  });
  await fc.assert(
    fc.property(
      fc.array(randomEvent, { maxLength: 40 }),
      fc.array(fc.double({ min: -1, max: 1, noNaN: true }), {
        minLength: 1,
        maxLength: 20,
      }),
      (events, alike) => {
        const howAlike = (a: number, b: number) =>
          alike[(a * b + a + b) % alike.length];
        const newTaskId = countedIds();
        const open = new Map<number, ListedTab>();
        let tasks: SavedTask[] = [];
        let separated: [number, number][] = [];
        const areTogether = (a: number, b: number) =>
          tasks.some((task) =>
            [a, b].every((id) => openTabIds(task).includes(id)),
          );

        for (const { change, id, other } of events) {
          const neighbors = [...open.keys()].filter(
            (tabId) => tabId !== id && areTogether(id, tabId),
          );
          switch (change) {
            case "opens":
              if (!open.has(id)) open.set(id, tab(id));
              break;
            case "closes":
              open.delete(id);
              tasks = removeTabs(tasks, new Map([[id, { how: "closed" }]]));
              separated = separated.filter((pair) => !pair.includes(id));
              break;
            case "moves":
              tasks = moveTab(tasks, id, { taskOfTab: other });
              break;
            case "splits":
              tasks = moveTab(tasks, id, { newTaskId: newTaskId() });
              break;
            case "joins":
              tasks = joinTasks(tasks, id, other);
              break;
          }
          if (change !== "closes") {
            separated.push(
              ...neighbors.map((tabId): [number, number] => [id, tabId]),
            );
          }
          separated = separated.filter(([a, b]) => !areTogether(a, b));
          const together = tasks.map(openTabIds);

          const tabs = [...open.values()];
          tasks = placeTabs(tasks, tabs, newTaskId);
          for (const ready of tabsReadyToGroup(tasks, tabs)) {
            tasks = groupTab(ready, tasks, tabs, howAlike, 0.3);
          }

          expect(tasks.flatMap(openTabIds).toSorted((a, b) => a - b)).toEqual(
            [...open.keys()].toSorted((a, b) => a - b),
          );
          expect(separated.filter(([a, b]) => areTogether(a, b))).toEqual([]);
          for (const [first, ...rest] of together) {
            expect(rest.every((tabId) => areTogether(first, tabId))).toBe(true);
          }
        }
      },
    ),
    { numRuns: 1000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

function tab(id: number, fields: Partial<ListedTab> = {}): ListedTab {
  return {
    id,
    title: `Page ${String(id)}`,
    address: `https://made-up.example/${String(id)}`,
    isLoading: false,
    ...fields,
  };
}

function openPage({ id, title, address }: ListedTab): SavedPage {
  return { state: "open", tabId: id, title, address };
}

function task(id: string, pages: SavedPage[]): SavedTask {
  return { id, name: id, pages };
}

function typed(name: string): Pick<SavedTask, "name" | "namedBy"> {
  return { name, namedBy: "user" };
}

function countedIds(): () => string {
  let count = 0;
  return () => `new ${String((count += 1))}`;
}

function sortedTabIds(task: SavedTask): number[] {
  return openTabIds(task).toSorted((a, b) => a - b);
}
