import * as fc from "fast-check";
import { expect, test } from "vitest";
import type { OpenTab } from "../../src/domain/graph.ts";
import { nameTask } from "../../src/domain/naming.ts";
import { alikePairs } from "../alike-pairs.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

test("a task is named after the search most like the rest of it, pages included", () => {
  const tabs = [search(0, "tickets"), search(1, "trains"), page(2, "Routes")];
  const howAlike = alikePairs({ "0,1": 0.5, "0,2": 0.1, "1,2": 0.2 });

  expect(nameTask({ tabIds: [0, 1, 2] }, tabs, howAlike)).toBe("trains");
});

test("a page more typical than every search doesn't name the task", () => {
  const tabs = [page(0, "Routes"), search(1, "tickets"), search(2, "trains")];
  const howAlike = alikePairs({ "0,1": 0.8, "0,2": 0.9, "1,2": 0.1 });

  expect(nameTask({ tabIds: [0, 1, 2] }, tabs, howAlike)).toBe("trains");
});

test("a task with no searches is named after the page title most like the rest of it", () => {
  const tabs = [page(0, "Tickets"), page(1, "Trains"), page(2, "Cabins")];
  const howAlike = alikePairs({ "0,1": 0.7, "0,2": 0.1, "1,2": 0.8 });

  expect(nameTask({ tabIds: [0, 1, 2] }, tabs, howAlike)).toBe("Trains");
});

test("a page with no title doesn't name a task that has a title", () => {
  const tabs = [page(0, "Tickets"), page(1, " "), page(2, "Cabins")];
  const howAlike = alikePairs({ "0,1": 0.7, "0,2": 0.1, "1,2": 0.8 });

  expect(nameTask({ tabIds: [0, 1, 2] }, tabs, howAlike)).toBe("Cabins");
});

test("a task whose pages have no titles is named after its most typical address", () => {
  const tabs = [
    page(0, "", "https://tickets.example/"),
    page(1, "", "https://trains.example/"),
    page(2, "", "https://cabins.example/"),
  ];
  const howAlike = alikePairs({ "0,1": 0.7, "0,2": 0.1, "1,2": 0.8 });

  expect(nameTask({ tabIds: [0, 1, 2] }, tabs, howAlike)).toBe(
    "https://trains.example/",
  );
});

test.each([
  { tabs: [search(7, "night trains")], name: "night trains" },
  { tabs: [page(7, "  Night trains ")], name: "Night trains" },
  { tabs: [page(7, " ", "https://a.example/")], name: "https://a.example/" },
  { tabs: [page(7, " ", "")], name: "Untitled task" },
  { tabs: [], name: "Untitled task" },
])("a task with at most one open tab is named $name", ({ tabs, name }) => {
  expect(nameTask({ tabIds: [7] }, tabs, alikePairs({}))).toBe(name);
});

test("a tie names the task after the tab that comes first in it", () => {
  const searches = [search(0, "tickets"), search(1, "trains")];
  const pages = [page(0, "Tickets"), page(1, "Trains")];
  const howAlike = alikePairs({ "0,1": 0.9 });

  expect(nameTask({ tabIds: [0, 1] }, searches, howAlike)).toBe("tickets");
  expect(nameTask({ tabIds: [1, 0] }, searches, howAlike)).toBe("trains");
  expect(nameTask({ tabIds: [1, 0] }, pages, howAlike)).toBe("Trains");
});

test("a closed tab doesn't count toward its task's name", () => {
  const tabs = [search(0, "tickets"), search(1, "trains"), page(2, "Routes")];
  const howAlike = alikePairs({ "0,1": 0.5, "0,2": 0.1, "1,2": 0.2 });

  expect(nameTask({ tabIds: [9, 0, 1, 2] }, tabs, howAlike)).toBe("trains");
});

test("in random tasks, the name is never blank, and moving tabs or opening others doesn't change it", async () => {
  const randomTabs = fc.uniqueArray(
    fc.record({
      id: fc.nat({ max: 400 }),
      title: fc.string(),
      address: fc.oneof(
        fc.webUrl(),
        fc.string().map((text) => search(0, text).address),
      ),
    }),
    { selector: ({ id }) => id, minLength: 1, maxLength: 300 },
  );

  await fc.assert(
    fc.property(
      randomTabs.chain((allTabs) =>
        fc.record({
          taskTabs: fc.subarray(allTabs, { minLength: 1 }),
          movedTabs: fc.shuffledSubarray(allTabs, {
            minLength: allTabs.length,
          }),
        }),
      ),
      fc.array(fc.double(), { minLength: 1, maxLength: 60 }),
      ({ taskTabs, movedTabs }, alike) => {
        const task = { tabIds: taskTabs.map(({ id }) => id) };
        const howAlike = (a: number, b: number) =>
          alike[(a * b + a + b) % alike.length];

        const name = nameTask(task, taskTabs, howAlike);

        expect(name.trim()).not.toBe("");
        expect(nameTask(task, movedTabs, howAlike)).toBe(name);
      },
    ),
    { numRuns: 300, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

function search(id: number, text: string): OpenTab {
  const address = `https://www.google.com/search?q=${encodeURIComponent(text)}`;
  return { id, title: `${text} - Google Search`, address };
}

function page(
  id: number,
  title: string,
  address = `https://page-${String(id)}.example/`,
): OpenTab {
  return { id, title, address };
}
