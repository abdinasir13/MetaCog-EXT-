import { expect, test } from "vitest";
import type { SavedTask } from "../../src/domain/saved-tasks.ts";
import { changeTasks, isTaskChange } from "../../src/domain/task-changes.ts";

test("only the renamed task gets the typed name, without spaces around it", () => {
  const [holiday, repairs] = [task("holiday"), task("repairs")];

  const changed = changeTasks(
    [holiday, repairs],
    [{ how: "renamed", taskId: "holiday", name: "  Trip to Oslo " }],
  );

  expect(changed).toEqual([
    { ...holiday, name: "Trip to Oslo", namedBy: "user" },
    repairs,
  ]);
});

test.each(["", "   ", "night trains"])(
  "the name %j changes nothing for a task named night trains",
  (name) => {
    const tasks = [{ ...task("holiday"), name: "night trains" }];

    expect(
      changeTasks(tasks, [{ how: "renamed", taskId: "holiday", name }]),
    ).toEqual(tasks);
  },
);

test("the last of two names stays", () => {
  const changed = changeTasks(
    [task("holiday")],
    [
      { how: "renamed", taskId: "holiday", name: "Oslo" },
      { how: "renamed", taskId: "holiday", name: "Rome" },
    ],
  );

  expect(changed.map(({ name }) => name)).toEqual(["Rome"]);
});

test("renaming a task that's gone changes nothing", () => {
  const tasks = [task("holiday")];

  expect(
    changeTasks(tasks, [{ how: "renamed", taskId: "gone", name: "Oslo" }]),
  ).toEqual(tasks);
});

test.each([
  [{ how: "renamed", taskId: "holiday", name: "Oslo" }, true],
  [{ how: "painted", taskId: "holiday", name: "Oslo" }, false],
  [{ how: "renamed", taskId: 1, name: "Oslo" }, false],
  [{ how: "renamed", taskId: "holiday" }, false],
  [{ how: "moved", tabId: 1, to: { newTaskId: "new" } }, true],
  [{ how: "moved", tabId: 1, to: { taskOfTab: 2 } }, true],
  [{ how: "moved", tabId: 1 }, false],
  [{ how: "moved", tabId: 1, to: {} }, false],
  [{ how: "moved", tabId: "1", to: { taskOfTab: 2 } }, false],
  [{ how: "joined", tabId: 1, otherTabId: 2 }, true],
  [{ how: "joined", tabId: 1 }, false],
  [undefined, false],
])("the message %j is a change to a task: %s", (message, isChange) => {
  expect(isTaskChange(message)).toBe(isChange);
});

test("changes are made in order, so a tab can move to a task that was just joined", () => {
  const open = (id: string, tabId: number): SavedTask => ({
    ...task(id),
    pages: [
      { state: "open", tabId, title: id, address: `https://${id}.example/` },
    ],
  });

  const changed = changeTasks(
    [open("trains", 1), open("hotels", 2), open("bees", 3)],
    [
      { how: "joined", tabId: 1, otherTabId: 2 },
      { how: "moved", tabId: 2, to: { taskOfTab: 3 } },
    ],
  );

  expect(changed.map(({ id, pages }) => [id, pages.length])).toEqual([
    ["trains", 1],
    ["bees", 2],
  ]);
});

function task(id: string): SavedTask {
  const page = { title: "Trains", address: "https://rail.example/" };
  return { id, name: id, pages: [{ state: "kept", ...page }] };
}
