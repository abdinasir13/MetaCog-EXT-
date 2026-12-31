import { expect, test } from "vitest";
import { highlights } from "../../src/domain/highlight.ts";

test("nothing is highlighted when no node is pointed at or focused", () => {
  const nodes = [nodeFor(1), nodeFor(2)];

  expect(highlights(nodes, undefined, undefined, true)).toEqual([]);
});

test("the node under the pointer glows", () => {
  const [other, pointed] = [nodeFor(1), nodeFor(2)];

  expect(highlights([other, pointed], 2, undefined, true)).toEqual([
    { node: pointed, glow: true, ring: false },
  ]);
});

test("the focused node has a ring", () => {
  const [other, focused] = [nodeFor(1), nodeFor(2)];

  expect(highlights([other, focused], undefined, 2, true)).toEqual([
    { node: focused, glow: false, ring: true },
  ]);
});

test("one node can glow while another has the ring", () => {
  const [pointed, focused] = [nodeFor(1), nodeFor(2)];

  expect(highlights([pointed, focused], 1, 2, true)).toEqual([
    { node: pointed, glow: true, ring: false },
    { node: focused, glow: false, ring: true },
  ]);
});

test("a node that is pointed at and focused has both", () => {
  const node = nodeFor(1);

  expect(highlights([node], 1, 1, true)).toEqual([
    { node, glow: true, ring: true },
  ]);
});

test("without window focus there is no ring, but the pointer still makes a glow", () => {
  const [pointed, focused] = [nodeFor(1), nodeFor(2)];

  expect(highlights([pointed, focused], 1, 2, false)).toEqual([
    { node: pointed, glow: true, ring: false },
  ]);
});

function nodeFor(tabId: number) {
  return { tabId, title: `Tab ${String(tabId)}`, x: 0, y: 0, titleWidth: 100 };
}
