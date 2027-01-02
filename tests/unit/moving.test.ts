import { expect, test } from "vitest";
import { areSeparated, joinTasks, moveTab } from "../../src/domain/moving.ts";
import type { SavedPage, SavedTask } from "../../src/domain/saved-tasks.ts";

test("a moved tab leaves its task for the other one, and the two are kept apart", () => {
  const trip = task("trip", [openPage(1), openPage(2)]);
  const bees = task("bees", [openPage(3)], { waitsFor: "next tab" });

  expect(moveTab([trip, bees], 2, { taskOfTab: 3 })).toEqual([
    { ...trip, pages: [openPage(1)] },
    {
      id: "bees",
      name: "bees",
      pages: [openPage(3), openPage(2)],
      keptApartFrom: ["trip"],
    },
  ]);
});

test("a tab moved to a new task names it, and the two are kept apart", () => {
  const trip = task("trip", [openPage(1), openPage(2)]);

  expect(moveTab([trip], 2, { newTaskId: "new" })).toEqual([
    { ...trip, pages: [openPage(1)] },
    {
      id: "new",
      name: "Page 2",
      pages: [openPage(2)],
      keptApartFrom: ["trip"],
    },
  ]);
});

test("moving a task's last tab removes the empty task, and keeps the other's name", () => {
  const trip = task("trip", [openPage(1)]);
  const bees = task("bees", [openPage(3)]);

  expect(moveTab([trip, bees], 1, { taskOfTab: 3 })).toEqual([
    { ...bees, pages: [openPage(3), openPage(1)] },
  ]);
});

test("moving a task's last open tab leaves its kept pages in it", () => {
  const trip = task("trip", [openPage(1), keptPage("Hotels")]);
  const bees = task("bees", [openPage(3)]);

  const [left, moved] = moveTab([trip, bees], 1, { taskOfTab: 3 });

  expect(left).toEqual({ ...trip, pages: [keptPage("Hotels")] });
  expect(moved.pages).toEqual([openPage(3), openPage(1)]);
});

test.each([
  { change: "to the task it's in", tabId: 1, to: { taskOfTab: 2 } },
  {
    change: "to the task of a tab that has closed",
    tabId: 1,
    to: { taskOfTab: 9 },
  },
  { change: "after it has closed", tabId: 9, to: { taskOfTab: 3 } },
  {
    change: "to a new task from one of its own",
    tabId: 3,
    to: { newTaskId: "new" },
  },
])("moving a tab $change changes nothing", ({ tabId, to }) => {
  const tasks = [
    task("trip", [openPage(1), openPage(2)]),
    task("bees", [openPage(3)]),
  ];

  expect(moveTab(tasks, tabId, to)).toEqual(tasks);
});

test("two joined tasks keep the first one's id, name, and place, and every page", () => {
  const bees = task("bees", [openPage(3)]);
  const other = task("other", [openPage(4)]);
  const trip = task("trip", [openPage(1), keptPage("Hotels")]);

  expect(joinTasks([bees, other, trip], 1, 3)).toEqual([
    other,
    { ...trip, pages: [openPage(1), keptPage("Hotels"), openPage(3)] },
  ]);
});

test.each([
  { other: "itself", otherTabId: 2 },
  { other: "a task whose tab has closed", otherTabId: 9 },
])("joining a task with $other changes nothing", ({ otherTabId }) => {
  const tasks = [task("trip", [openPage(1), openPage(2)])];

  expect(joinTasks(tasks, 1, otherTabId)).toEqual(tasks);
});

test("joining two separated tasks ends their separation, and keeps the ones from other tasks", () => {
  const separated = moveTab(
    [task("trip", [openPage(1), openPage(2), openPage(3)])],
    2,
    { newTaskId: "second" },
  );
  const all = moveTab(separated, 3, { newTaskId: "third" });

  const [joined, third] = joinTasks(all, 1, 2);

  expect(joined.id).toBe("trip");
  expect(joined.keptApartFrom).toEqual(["third"]);
  expect(areSeparated(joined, third)).toBe(true);
});

test("a tab moved on to a third task stays apart from every task it was taken from", () => {
  const separated = moveTab(
    [task("trip", [openPage(1), openPage(2)]), task("bees", [openPage(3)])],
    2,
    { newTaskId: "new" },
  );

  const [trip, bees] = moveTab(separated, 2, { taskOfTab: 3 });

  expect(bees.pages).toEqual([openPage(3), openPage(2)]);
  expect(areSeparated(trip, bees)).toBe(true);
});

test("moving the same tab twice to the same new task moves it once", () => {
  const move = (tasks: SavedTask[]) => moveTab(tasks, 2, { newTaskId: "new" });
  const once = move([task("trip", [openPage(1), openPage(2)])]);
  const withAnother = moveTab(once, 1, { taskOfTab: 2 });

  expect(move(once)).toEqual(once);
  expect(move(withAnother)).toEqual(withAnother);
});

test("a task named after the tab that left is named after one that stayed", () => {
  const trip = task("trip", [openPage(1), openPage(2)], { name: "Page 1" });

  const names = moveTab([trip], 1, { newTaskId: "new" }).map(
    ({ name }) => name,
  );

  expect(names).toEqual(["Page 2", "Page 1"]);
});

test("a typed name stays with its task when the tab with the same title leaves", () => {
  const trip = task("trip", [openPage(1), openPage(2)], {
    name: "Page 1",
    namedBy: "user",
  });

  const [left] = moveTab([trip], 1, { newTaskId: "new" });

  expect(left).toMatchObject({ name: "Page 1", namedBy: "user" });
});

test("a task keeps its own name when the last tab of a renamed task moves in", () => {
  const trip = task("trip", [openPage(1)], { name: "Oslo", namedBy: "user" });
  const bees = task("bees", [openPage(3)]);

  const [moved] = moveTab([trip, bees], 1, { taskOfTab: 3 });

  expect(moved.name).toBe("bees");
  expect(moved.namedBy).toBeUndefined();
});

test.each([
  { names: "only the first is typed", first: true, other: false, kept: "trip" },
  { names: "only the other is typed", first: false, other: true, kept: "bees" },
  { names: "both are typed", first: true, other: true, kept: "trip" },
])("when two tasks are joined and $names, $kept stays", (typed) => {
  const named = (isTyped: boolean) =>
    isTyped ? ({ namedBy: "user" } as const) : {};
  const trip = task("trip", [openPage(1)], named(typed.first));
  const bees = task("bees", [openPage(3)], named(typed.other));

  expect(joinTasks([trip, bees], 1, 3)).toMatchObject([
    { id: "trip", name: typed.kept, namedBy: "user" },
  ]);
});

test("a moved page leaves its search behind, and joining tasks doesn't change which search a page is from", () => {
  const fromSearch = "https://duckduckgo.com/?q=night+trains";
  const open = (tabId: number, title: string) =>
    ({
      state: "open",
      tabId,
      title,
      address: `https://${title}.example/`,
      fromSearch,
    }) as const;
  const tasks = [
    { id: "trip", name: "Trip", pages: [open(1, "trains"), open(2, "hotels")] },
    { id: "bees", name: "Bees", pages: [open(3, "honey")] },
  ];
  const searches = (changed: readonly SavedTask[]) =>
    changed.map(({ pages }) => pages.map((page) => page.fromSearch));

  expect(searches(moveTab(tasks, 1, { taskOfTab: 3 }))).toEqual([
    [fromSearch],
    [fromSearch, undefined],
  ]);
  expect(searches(joinTasks(tasks, 1, 3))).toEqual([
    [fromSearch, fromSearch, fromSearch],
  ]);
});

function task(
  id: string,
  pages: SavedPage[],
  fields: Partial<SavedTask> = {},
): SavedTask {
  return { id, name: id, pages, ...fields };
}

function openPage(tabId: number): SavedPage {
  const title = `Page ${String(tabId)}`;
  const address = `https://site-${String(tabId)}.example/`;
  return { state: "open", tabId, title, address };
}

function keptPage(title: string): SavedPage {
  return { state: "kept", title, address: "https://kept.example/" };
}
