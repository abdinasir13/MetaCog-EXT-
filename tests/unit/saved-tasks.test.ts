import * as fc from "fast-check";
import { expect, test } from "vitest";
import type { OpenTab } from "../../src/domain/graph.ts";
import {
  fromSaved,
  matchTabs,
  removeTabs,
  toSaved,
  type SavedPage,
  type SavedTask,
} from "../../src/domain/saved-tasks.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

const randomTasks = fc
  .array(
    fc.array(fc.record({ site: fc.nat({ max: 5 }), open: fc.boolean() }), {
      minLength: 1,
      maxLength: 8,
    }),
    { maxLength: 12 },
  )
  .map((tasks) =>
    tasks.map((pages, taskIndex) =>
      task({
        id: `task ${String(taskIndex)}`,
        pages: pages.map(({ site, open }, pageIndex) =>
          open
            ? openPage(taskIndex * 8 + pageIndex, siteAddress(site))
            : keptPage(siteAddress(site)),
        ),
      }),
    ),
  );
const randomTabs = fc.uniqueArray(
  fc
    .record({ id: fc.nat({ max: 120 }), site: fc.nat({ max: 5 }) })
    .map(({ id, site }) => tab(id, siteAddress(site))),
  { selector: ({ id }) => id, maxLength: 40 },
);

test("tasks read back during the same browser run are unchanged", () => {
  const tasks = [
    task({
      name: "Night trains",
      namedBy: "user",
      keptApartFrom: ["repairs"],
      pages: [
        openPage(7, "https://rail.example/"),
        { ...openPage(8, "https://map.example/"), waitsFor: "grouping" },
        keptPage("https://hotel.example/"),
      ],
    }),
  ];

  const stored: unknown = JSON.parse(JSON.stringify(toSaved(tasks, "run 1")));

  expect(fromSaved(stored, "run 1")).toEqual(tasks);
});

test.each(["grouping", "next tab"] as const)(
  "a task that waits for %s still does when it's read back",
  (waitsFor) => {
    const tasks = [task({ waitsFor })];

    const stored: unknown = JSON.parse(JSON.stringify(toSaved(tasks, "run 1")));

    expect(fromSaved(stored, "run 1")).toEqual(tasks);
  },
);

test("after a browser restart, no saved page still points at an old tab", () => {
  const tasks = [
    task({
      pages: [
        openPage(7, "https://rail.example/"),
        keptPage("https://hotel.example/"),
      ],
    }),
  ];

  expect(fromSaved(toSaved(tasks, "run 1"), "run 2")).toEqual([
    task({
      pages: [
        keptPage("https://rail.example/"),
        keptPage("https://hotel.example/"),
      ],
    }),
  ]);
});

test.each([
  ["missing", undefined],
  ["empty", null],
  ["text", "tasks"],
  ["a list", []],
  ["an object without a version", { tasks: [task({})] }],
  ["an older version", { version: 0, tasks: [task({})] }],
  ["a newer version", { version: 2, tasks: [task({})] }],
  ["without tasks", { version: 1 }],
  ["tasks that aren't a list", { version: 1, tasks: { 0: task({}) } }],
])("saved data that is %s gives no tasks", (_, saved) => {
  expect(fromSaved(saved, "run 1")).toEqual([]);
});

test.each([
  ["isn't an object", "task"],
  ["has no id", { ...task({}), id: undefined }],
  ["has no name", { ...task({}), name: undefined }],
  ["has no list of pages", { ...task({}), pages: "https://rail.example/" }],
  ["has no pages", task({ pages: [] })],
  ["has a page without a title", withPage({ title: undefined })],
  ["has a page without an address", withPage({ address: 7 })],
  ["waits for something unknown", { ...task({}), waitsFor: "lunch" }],
  ["is kept apart from a number", { ...task({}), keptApartFrom: [7] }],
  ["was named by something unknown", { ...task({}), namedBy: "a cat" }],
  ["has a page in an unknown state", withPage({ state: "lost" })],
  ["has an open page without a tab", withPage({ state: "open" })],
  [
    "has an open page with a broken tab id",
    withPage({ state: "open", tabId: 1.5 }),
  ],
  [
    "has an open page that waits for something unknown",
    withPage({ state: "open", tabId: 7, waitsFor: "lunch" }),
  ],
])("a saved task that %s is left out, and the others stay", (_, damaged) => {
  const healthy = task({ id: "healthy" });
  const saved = {
    version: 1,
    browserRunId: "run 1",
    tasks: [damaged, healthy],
  };

  expect(fromSaved(saved, "run 1")).toEqual([healthy]);
});

test("when damaged data puts one tab in two tasks, the tab ends up in one", () => {
  const first = task({ id: "a", pages: [openPage(7, "https://a.example/")] });
  const second = task({ id: "b", pages: [openPage(7, "https://b.example/")] });
  const saved = toSaved([first, second], "run 1");

  const tasks = matchTabs(fromSaved(saved, "run 1"), [
    tab(7, "https://b.example/"),
  ]);

  expect(tasks).toEqual([
    { ...first, pages: [keptPage("https://a.example/")] },
    second,
  ]);
});

test("a reopened tab returns to its task with its new id, in the same place", () => {
  const trains = task({
    id: "trains",
    pages: [
      keptPage("https://rail.example/"),
      keptPage("https://hotel.example/"),
      keptPage("https://map.example/"),
    ],
  });
  const bikes = task({
    id: "bikes",
    pages: [keptPage("https://bike.example/")],
  });

  const tasks = matchTabs(
    [trains, bikes],
    [
      tab(41, "https://bike.example/"),
      tab(42, "https://map.example/"),
      tab(43, "https://rail.example/"),
    ],
  );

  expect(tasks).toEqual([
    {
      ...trains,
      pages: [
        openPage(43, "https://rail.example/"),
        keptPage("https://hotel.example/"),
        openPage(42, "https://map.example/"),
      ],
    },
    { ...bikes, pages: [openPage(41, "https://bike.example/")] },
  ]);
});

test("two reopened tabs with the same address return to one task each", () => {
  const trains = task({
    id: "trains",
    pages: [keptPage("https://a.example/")],
  });
  const bikes = task({ id: "bikes", pages: [keptPage("https://a.example/")] });

  const tasks = matchTabs(
    [trains, bikes],
    [tab(41, "https://a.example/"), tab(42, "https://a.example/")],
  );

  expect(tasks).toEqual([
    { ...trains, pages: [openPage(41, "https://a.example/")] },
    { ...bikes, pages: [openPage(42, "https://a.example/")] },
  ]);
});

test("of two reopened tabs with the same address, each returns to the task that had its title", () => {
  const trains = task({
    id: "trains",
    pages: [keptPage("https://a.example/", "Trains")],
  });
  const bikes = task({
    id: "bikes",
    pages: [keptPage("https://a.example/", "Bikes")],
  });

  const tasks = matchTabs(
    [trains, bikes],
    [
      tab(41, "https://a.example/", "Bikes"),
      tab(42, "https://a.example/", "Trains"),
    ],
  );

  expect(tasks).toEqual([
    { ...trains, pages: [openPage(42, "https://a.example/", "Trains")] },
    { ...bikes, pages: [openPage(41, "https://a.example/", "Bikes")] },
  ]);
});

test("a reopened tab returns to its task even if its title changed", () => {
  const trains = task({ pages: [keptPage("https://a.example/", "Trains")] });

  const tasks = matchTabs([trains], [tab(41, "https://a.example/", "")]);

  expect(tasks).toEqual([
    { ...trains, pages: [openPage(41, "https://a.example/", "")] },
  ]);
});

test("a tab that goes to another page stays in its task, and the new page is saved", () => {
  const trains = task({
    id: "trains",
    pages: [openPage(7, "https://rail.example/", "Trains")],
  });
  const hotels = task({
    id: "hotels",
    pages: [keptPage("https://hotel.example/", "Hotels")],
  });

  const tasks = matchTabs(
    [trains, hotels],
    [tab(7, "https://hotel.example/", "Hotels")],
  );

  expect(tasks).toEqual([
    { ...trains, pages: [openPage(7, "https://hotel.example/", "Hotels")] },
    hotels,
  ]);
});

const trainSearch = "https://duckduckgo.com/?q=night+trains";
const hotelSearch = "https://duckduckgo.com/?q=hotels";

test.each([
  ["a link on its results page", trainSearch, undefined, "a:", trainSearch],
  ["another link after that", "a:", trainSearch, "b:", trainSearch],
  ["the results page again", "a:", trainSearch, trainSearch, undefined],
  ["another search", trainSearch, undefined, hotelSearch, undefined],
  ["a link on any other page", "a:", undefined, "b:", undefined],
])(
  "after %s, a tab that went from %s (from %s) to %s is from the search %s",
  (_, before, fromSearch, address, expected) => {
    const page = { state: "open", tabId: 7, title: "Trains" } as const;
    const saved = { ...page, address: before, fromSearch };
    const task = { id: "holiday", name: "Holiday", pages: [saved] };

    const [{ pages }] = matchTabs([task], [{ id: 7, title: "Next", address }]);

    expect(pages).toEqual([
      { ...page, title: "Next", address, fromSearch: expected },
    ]);
  },
);

test("a page still belongs to its search after its window closes, the browser restarts, and it's reopened", () => {
  const page = { title: "Trains", address: "a:", fromSearch: trainSearch };
  const task: SavedTask = {
    id: "holiday",
    name: "Holiday",
    pages: [{ state: "open", tabId: 7, ...page }],
  };

  const kept = removeTabs([task], new Map([[7, { how: "window closed" }]]));
  const restarted = fromSaved(toSaved([task], "first run"), "second run");

  for (const tasks of [kept, restarted]) {
    expect(tasks).toMatchObject([{ pages: [{ state: "kept", ...page }] }]);
    expect(
      matchTabs(tasks, [{ id: 9, title: "Trains", address: "a:" }]),
    ).toMatchObject([{ pages: [{ state: "open", tabId: 9, ...page }] }]);
  }
});

test("a saved page whose search isn't text is damaged, so its task isn't read", () => {
  const page = { state: "kept", title: "Trains", address: "a:", fromSearch: 7 };
  const tasks = [{ id: "holiday", name: "Holiday", pages: [page] }];

  expect(fromSaved({ version: 1, browserRunId: "run", tasks }, "run")).toEqual(
    [],
  );
});

test("a tab with an address no task has joins no task", () => {
  const trains = task({ pages: [keptPage("https://rail.example/")] });

  expect(matchTabs([trains], [tab(41, "https://bike.example/")])).toEqual([
    trains,
  ]);
});

test("a page whose tab isn't listed stays as it is, because its closing is reported separately", () => {
  const trains = task({ pages: [openPage(7, "https://rail.example/")] });

  expect(matchTabs([trains], [tab(8, "https://rail.example/")])).toEqual([
    trains,
  ]);
});

test("of two tabs with a kept page's address, the one with its title gets the place", () => {
  const trains = task({ pages: [keptPage("https://a.example/", "Trains")] });

  const tasks = matchTabs(
    [trains],
    [
      tab(41, "https://a.example/", "Trains"),
      tab(42, "https://a.example/", "Bikes"),
    ],
  );

  expect(tasks).toEqual([
    { ...trains, pages: [openPage(41, "https://a.example/", "Trains")] },
  ]);
});

test("with random tasks and tabs, every saved page survives and no tab is in two places", async () => {
  await fc.assert(
    fc.property(randomTasks, randomTabs, (tasks, tabs) => {
      const matched = matchTabs(tasks, tabs);

      expect(matched.map(({ id, pages }) => [id, pages.length])).toEqual(
        tasks.map(({ id, pages }) => [id, pages.length]),
      );
      const tabIds = openTabIds(matched);
      expect(new Set(tabIds).size).toBe(tabIds.length);
    }),
    { numRuns: 1000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("with random tasks and tabs, a kept page is left only when no spare tab has its address", async () => {
  await fc.assert(
    fc.property(randomTasks, randomTabs, (tasks, tabs) => {
      const matched = matchTabs(tasks, tabs);

      const inTask = new Set(openTabIds(matched));
      const spareAddresses = new Set(
        tabs.filter(({ id }) => !inTask.has(id)).map(({ address }) => address),
      );
      const keptAddresses = matched.flatMap(({ pages }) =>
        pages
          .filter(({ state }) => state === "kept")
          .map((page) => page.address),
      );
      expect(
        keptAddresses.filter((address) => spareAddresses.has(address)),
      ).toEqual([]);
    }),
    { numRuns: 1000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("a tab closed by the user leaves its task, and the task's other pages stay", () => {
  const trains = task({
    pages: [
      openPage(7, "https://rail.example/"),
      openPage(8, "https://hotel.example/"),
    ],
  });

  expect(removeTabs([trains], new Map([[7, { how: "closed" }]]))).toEqual([
    { ...trains, pages: [openPage(8, "https://hotel.example/")] },
  ]);
});

test("closing a task's last tab removes the task, and the other tasks stay", () => {
  const trains = task({
    id: "trains",
    pages: [openPage(7, "https://rail.example/")],
  });
  const bikes = task({
    id: "bikes",
    pages: [openPage(8, "https://bike.example/")],
  });

  expect(
    removeTabs([trains, bikes], new Map([[7, { how: "closed" }]])),
  ).toEqual([bikes]);
});

test("closing a window keeps its pages in their tasks", () => {
  const trains = task({
    pages: [
      openPage(7, "https://rail.example/"),
      openPage(8, "https://hotel.example/"),
    ],
  });

  const tasks = removeTabs(
    [trains],
    new Map([
      [7, { how: "window closed" }],
      [8, { how: "window closed" }],
    ]),
  );

  expect(tasks).toEqual([
    {
      ...trains,
      pages: [
        keptPage("https://rail.example/"),
        keptPage("https://hotel.example/"),
      ],
    },
  ]);
});

test("a tab that Chrome gives a new id while it's open stays in its task", () => {
  const trains = task({
    pages: [
      openPage(7, "https://rail.example/", "Trains"),
      keptPage("https://hotel.example/"),
    ],
  });

  const tasks = removeTabs(
    [trains],
    new Map([[7, { how: "replaced", newTabId: 9 }]]),
  );

  expect(tasks).toEqual([
    {
      ...trains,
      pages: [
        openPage(9, "https://rail.example/", "Trains"),
        keptPage("https://hotel.example/"),
      ],
    },
  ]);
});

test("a tab's new id that was seen before Chrome reported the change ends up only in its old task", () => {
  const trains = task({
    id: "trains",
    pages: [openPage(7, "https://rail.example/", "Trains")],
  });
  const started = task({
    id: "started",
    pages: [openPage(9, "https://rail.example/", "Trains")],
  });

  const tasks = removeTabs(
    [trains, started],
    new Map([[7, { how: "replaced", newTabId: 9 }]]),
  );

  expect(tasks).toEqual([
    { ...trains, pages: [openPage(9, "https://rail.example/", "Trains")] },
  ]);
});

function task(fields: Partial<SavedTask>): SavedTask {
  return {
    id: "task",
    name: "",
    pages: [keptPage("https://made-up.example/")],
    ...fields,
  };
}

function withPage(fields: Record<string, unknown>) {
  return {
    ...task({}),
    pages: [{ ...keptPage("https://made-up.example/"), ...fields }],
  };
}

function openPage(
  tabId: number,
  address: string,
  title = "",
): Extract<SavedPage, { state: "open" }> {
  return { state: "open", tabId, title, address };
}

function keptPage(address: string, title = ""): SavedPage {
  return { state: "kept", title, address };
}

function tab(id: number, address: string, title = ""): OpenTab {
  return { id, title, address };
}

function siteAddress(site: number): string {
  return `https://site-${String(site)}.example/`;
}

function openTabIds(tasks: readonly SavedTask[]): number[] {
  return tasks.flatMap(({ pages }) =>
    pages.flatMap((page) => (page.state === "open" ? [page.tabId] : [])),
  );
}
