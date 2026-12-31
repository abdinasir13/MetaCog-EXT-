import * as fc from "fast-check";
import { expect, test } from "vitest";
import { buildGraph } from "../../src/domain/graph.ts";
import { failAfterFiveSeconds } from "../time-limit.ts";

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
    { plugins: [failAfterFiveSeconds] },
  );
});
