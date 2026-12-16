import { expect, test } from "vitest";
import { fitTitle } from "../../src/title.ts";

const measure = (text: string) => Array.from(text).length * 10;

test("a title that fits is unchanged", () => {
  expect(fitTitle("Trains", 60, measure)).toBe("Trains");
});

test("a title that is too long is cut with an ellipsis", () => {
  expect(fitTitle("Night trains", 60, measure)).toBe("Night…");
});

test("a cut title has no space before the ellipsis", () => {
  expect(fitTitle("Night trains", 70, measure)).toBe("Night…");
});

test("a title with no room is empty", () => {
  expect(fitTitle("Trains", 10, measure)).toBe("");
});

test("an emoji is never split in half", () => {
  expect(fitTitle("🚂🚃🚃🚃", 30, measure)).toBe("🚂🚃…");
});
