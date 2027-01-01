import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  fitTitle,
  fullTitleRoom,
  placeFullTitle,
  titlePanel,
} from "../../src/domain/title.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

test("a title that fits is unchanged", () => {
  expect(fitTitle("Trains", 60, tenPixelsPerCharacter)).toBe("Trains");
});

test("a title that is too long is cut with an ellipsis", () => {
  expect(fitTitle("Night trains", 60, tenPixelsPerCharacter)).toBe("Night…");
});

test("a cut title has no space before the ellipsis", () => {
  expect(fitTitle("Night trains", 70, tenPixelsPerCharacter)).toBe("Night…");
});

test("a title with no room is empty", () => {
  expect(fitTitle("Trains", 10, tenPixelsPerCharacter)).toBe("");
});

test("an emoji is never split in half", () => {
  expect(fitTitle("🚂🚃🚃🚃", 30, tenPixelsPerCharacter)).toBe("🚂🚃…");
});

test("a title of 500 characters that fits is unchanged", () => {
  const plain = "a".repeat(500);
  const endsWithEmoji = `${"a".repeat(498)}🚂`;

  expect(fitTitle(plain, 10_000, tenPixelsPerCharacter)).toBe(plain);
  expect(fitTitle(endsWithEmoji, 10_000, tenPixelsPerCharacter)).toBe(
    endsWithEmoji,
  );
});

test.each([
  ["plain text", "a".repeat(501), `${"a".repeat(500)}…`],
  [
    "an emoji just before the cut",
    `${"a".repeat(498)}🚂 and more`,
    `${"a".repeat(498)}🚂…`,
  ],
  [
    "an emoji at the cut",
    `${"a".repeat(499)}🚂 and more`,
    `${"a".repeat(499)}…`,
  ],
  [
    "a space before the cut",
    `${"a".repeat(499)} and more`,
    `${"a".repeat(499)}…`,
  ],
])(
  "a title cut at 500 characters ends with an ellipsis: %s",
  (_name, title, expected) => {
    expect(fitTitle(title, 10_000, tenPixelsPerCharacter)).toBe(expected);
  },
);

test("a random title is never wider than its space", async () => {
  const character = fc.oneof(
    fc.constant(" "),
    fc.string({ unit: "grapheme", minLength: 1, maxLength: 1 }),
  );

  await fc.assert(
    fc.property(
      fc.string({ unit: character, maxLength: 600 }),
      fc.nat({ max: 1000 }),
      fc.func(fc.nat({ max: 1000 })),
      (title, space, randomWidth) => {
        const measureRandomly = (text: string) =>
          text === "" ? 0 : randomWidth(text);

        expect(
          measureRandomly(fitTitle(title, space, measureRandomly)),
        ).toBeLessThanOrEqual(space);
      },
    ),
    { numRuns: 1000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("a full title that exactly fits stays to the right of its node", () => {
  const node = { x: 100, y: 100 };
  const layout = { radius: 5, titleOffset: 11 };
  const graph = { width: 400, height: 300 };

  expect(placeFullTitle(node, 279, layout, graph)).toEqual({ x: 111, y: 100 });
});

test("a full title one pixel too wide goes below its node, against the right edge", () => {
  const node = { x: 100, y: 100 };
  const layout = { radius: 5, titleOffset: 11 };
  const graph = { width: 400, height: 300 };

  expect(placeFullTitle(node, 280, layout, graph)).toEqual({ x: 110, y: 121 });
});

test("a full title goes above its node only when there is no room below", () => {
  const lowestWithRoom = { x: 100, y: 267 };
  const tooLow = { x: 100, y: 268 };
  const layout = { radius: 5, titleOffset: 11 };
  const graph = { width: 400, height: 300 };

  expect(placeFullTitle(lowestWithRoom, 280, layout, graph).y).toBe(288);
  expect(placeFullTitle(tooLow, 280, layout, graph).y).toBe(247);
});

test("a full title wider than the graph starts at the left edge", () => {
  const node = { x: 100, y: 100 };
  const layout = { radius: 5, titleOffset: 11 };
  const graph = { width: 400, height: 300 };

  expect(placeFullTitle(node, 500, layout, graph).x).toBe(10);
});

test("a full title's panel never crosses an edge of the graph", async () => {
  const layout = { radius: 5, titleOffset: 11 };
  const graph = { width: 400, height: 300 };
  const halfPanelHeight = 11.5;

  await fc.assert(
    fc.property(
      fc.integer({ min: 12, max: 388 }),
      fc.integer({ min: 12, max: 288 }),
      fc.integer({ min: 0, max: 380 }),
      (x, y, width) => {
        const place = placeFullTitle({ x, y }, width, layout, graph);

        expect(place.x).toBeGreaterThanOrEqual(10);
        expect(place.x + width).toBeLessThanOrEqual(390);
        expect(place.y - halfPanelHeight).toBeGreaterThanOrEqual(0);
        expect(place.y + halfPanelHeight).toBeLessThanOrEqual(300);
      },
    ),
    { examples: [[100, 269, 280]] },
  );
});

test("the widest full title has a panel exactly as wide as the graph allows", () => {
  const node = { x: 100, y: 100 };
  const layout = { radius: 5, titleOffset: 11 };
  const graph = { width: 400, height: 300 };
  const titleWidth = fullTitleRoom(graph);

  const title = placeFullTitle(node, titleWidth, layout, graph);
  const panel = titlePanel(title, titleWidth);

  expect(panel.x).toBeGreaterThan(0);
  expect(panel.x + panel.width).toBe(graph.width - panel.x);
});

test("a full title sits in the middle of its panel", () => {
  const title = { x: 100, y: 50 };
  const titleWidth = 80;

  const panel = titlePanel(title, titleWidth);

  expect(panel.x).toBeLessThan(title.x);
  expect(panel.x + panel.width / 2).toBe(title.x + titleWidth / 2);
  expect(panel.height).toBeGreaterThan(0);
  expect(panel.y + panel.height / 2).toBe(title.y);
});

function tenPixelsPerCharacter(text: string): number {
  return Array.from(text).length * 10;
}
