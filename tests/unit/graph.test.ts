import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  buildGraph,
  nodeId,
  tabToSelect,
  toOpenTabs,
} from "../../src/domain/graph.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

const results = "https://duckduckgo.com/?q=night+trains";

test("no tabs give an empty graph", () => {
  const graphPage = "chrome-extension://metacog/newtab.html";

  expect(buildGraph([], graphPage)).toEqual([]);
});

test("one tab gives one node with its title", () => {
  const graphPage = "chrome-extension://metacog/newtab.html";
  const tabs = [{ id: 7, title: "Night trains", address: "https://a.test/" }];

  expect(buildGraph(tabs, graphPage)).toEqual([
    { tabId: 7, title: "Night trains" },
  ]);
});

test.each(["", "   "])("a tab titled %j shows its address", (title) => {
  const graphPage = "chrome-extension://metacog/newtab.html";
  const tabs = [{ id: 7, title, address: "https://a.test/" }];

  expect(buildGraph(tabs, graphPage)).toEqual([
    { tabId: 7, title: "https://a.test/" },
  ]);
});

test("a tab with no title or address is called Untitled tab", () => {
  const graphPage = "chrome-extension://metacog/newtab.html";
  const tabs = [{ id: 7, title: "", address: "" }];

  expect(buildGraph(tabs, graphPage)).toEqual([
    { tabId: 7, title: "Untitled tab" },
  ]);
});

test.each([
  "chrome://newtab/",
  "edge://newtab/",
  "chrome-extension://metacog/newtab.html",
])("the extension's own page %s gets no node", (address) => {
  const graphPage = "chrome-extension://metacog/newtab.html";
  const tabs = [{ id: 7, title: "MetaCog", address }];

  expect(buildGraph(tabs, graphPage)).toEqual([]);
});

test.each(["http://newtab/", "https://newtab/"])(
  "a website at %s gets a node",
  (address) => {
    const graphPage = "chrome-extension://metacog/newtab.html";
    const tabs = [{ id: 7, title: "Team links", address }];

    expect(buildGraph(tabs, graphPage)).toEqual([
      { tabId: 7, title: "Team links" },
    ]);
  },
);

test("a loaded tab keeps its title and address", () => {
  const tabs = [{ id: 7, title: "Night trains", url: "https://a.test/" }];

  expect(toOpenTabs(tabs)).toEqual([
    {
      id: 7,
      title: "Night trains",
      address: "https://a.test/",
      isLoading: false,
    },
  ]);
});

test("a tab going to another page keeps the address it still shows", () => {
  const tabs = [
    { id: 7, url: "https://a.test/", pendingUrl: "https://b.test/" },
  ];

  expect(toOpenTabs(tabs)).toEqual([
    { id: 7, title: "", address: "https://a.test/", isLoading: false },
  ]);
});

test.each([{ url: "" }, {}])(
  "a new tab with %j has the address it is going to",
  (shown) => {
    const tabs = [{ id: 7, ...shown, pendingUrl: "https://b.test/" }];

    expect(toOpenTabs(tabs)).toEqual([
      { id: 7, title: "", address: "https://b.test/", isLoading: false },
    ]);
  },
);

test("a tab with no title or address is still an open tab", () => {
  expect(toOpenTabs([{ id: 7 }])).toEqual([
    { id: 7, title: "", address: "", isLoading: false },
  ]);
});

test("a tab without an ID is left out, because nothing could select it", () => {
  const tabs = [
    { title: "No ID", url: "https://a.test/" },
    { id: 0, title: "Night trains", url: "https://b.test/" },
  ];

  expect(toOpenTabs(tabs)).toEqual([
    {
      id: 0,
      title: "Night trains",
      address: "https://b.test/",
      isLoading: false,
    },
  ]);
});

test.each([
  { status: "loading", isLoading: true },
  { status: "complete", isLoading: false },
  { status: "unloaded", isLoading: false },
])("a tab that Chrome calls $status is loading: $isLoading", (tab) => {
  const [{ isLoading }] = toOpenTabs([{ id: 7, status: tab.status }]);

  expect(isLoading).toBe(tab.isLoading);
});

test.each([
  {
    node: { taskId: "task:7", title: "Trip to Oslo", tabCount: 1 } as const,
    id: "task:7",
  },
  {
    node: {
      searchId: "search:7",
      title: "night trains",
      address: results,
    } as const,
    id: "search:7",
  },
  { node: { tabId: 7, title: "Night trains" }, id: 7 },
])(
  "a task, a search, and a tab numbered 7 have different IDs: $id",
  ({ node, id }) => {
    expect(nodeId(node)).toBe(id);
  },
);

test("selecting a tab's node goes to that tab", () => {
  expect(tabToSelect({ tabId: 7, title: "Night trains" })).toBe(7);
});

test("selecting a search goes to the tab that shows its results page", () => {
  const search = { title: "night trains", address: results, openTabId: 7 };

  expect(tabToSelect({ searchId: "search:7", ...search })).toBe(7);
});

test.each([
  { taskId: "task:7", title: "Trip to Oslo", tabCount: 1 },
  { searchId: "search:7", title: "night trains", address: results },
] as const)("selecting $title, which isn't a tab, goes to no tab", (node) => {
  expect(tabToSelect(node)).toBeUndefined();
});

test("every tab except the extension's own pages gets exactly one titled node", async () => {
  const graphPage = "chrome-extension://metacog/newtab.html";
  const ownPages = ["chrome://newtab/", "edge://newtab/", graphPage];
  const tab = fc.record({
    id: fc.nat(),
    title: fc.string(),
    address: fc.oneof(fc.webUrl(), fc.constantFrom("", ...ownPages)),
  });

  await fc.assert(
    fc.property(
      fc.uniqueArray(tab, { selector: ({ id }) => id, maxLength: 400 }),
      (tabs) => {
        const nodes = buildGraph(tabs, graphPage);

        expect(nodes.map(({ tabId }) => tabId)).toEqual(
          tabs
            .filter(({ address }) => !ownPages.includes(address))
            .map(({ id }) => id),
        );
        expect(nodes.every(({ title }) => title.trim() !== "")).toBe(true);
      },
    ),
    { plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});
