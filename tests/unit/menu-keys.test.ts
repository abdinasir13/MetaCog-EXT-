import { expect, test } from "vitest";
import { nextItem } from "../../src/domain/menu-keys.ts";

const labels = ["New task", "Bees", "Bikes", "Trains"];

test.each([
  { key: "ArrowDown", from: 1, to: 2 },
  { key: "ArrowDown", from: 3, to: 0 },
  { key: "ArrowUp", from: 2, to: 1 },
  { key: "ArrowUp", from: 0, to: 3 },
  { key: "Home", from: 2, to: 0 },
  { key: "End", from: 1, to: 3 },
  { key: "b", from: 0, to: 1 },
  { key: "B", from: 1, to: 2 },
  { key: "b", from: 2, to: 1 },
  { key: "n", from: 0, to: 0 },
])("$key moves from item $from to item $to", ({ key, from, to }) => {
  expect(nextItem(labels, from, key)).toBe(to);
});

test.each(["Enter", " ", "Tab", "Escape", "z"])(
  "the key %j moves to no item",
  (key) => {
    expect(nextItem(labels, 1, key)).toBeUndefined();
  },
);

test("an empty menu has no item to move to", () => {
  for (const key of ["ArrowDown", "ArrowUp", "End"]) {
    expect(nextItem([], -1, key)).toBeUndefined();
  }
});
