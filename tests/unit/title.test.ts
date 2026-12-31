import * as fc from "fast-check";
import { expect, test } from "vitest";
import { fitTitle, placeFullTitle } from "../../src/title.ts";

const measure = (text: string) => Array.from(text).length * 10;
const layout = { radius: 5, titleOffset: 11 };
const size = { width: 400, height: 300 };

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
    {
      numRuns: 1000,
      plugins: [fc.interruptAfterTimeLimit(5000, { failOnInterrupt: true })],
    },
  );
});

test("a full title that exactly fits stays to the right of its node", () => {
  expect(placeFullTitle({ x: 100, y: 100 }, 279, layout, size)).toEqual({
    x: 111,
    y: 100,
  });
});

test("a full title one pixel too wide goes below its node, against the right edge", () => {
  expect(placeFullTitle({ x: 100, y: 100 }, 280, layout, size)).toEqual({
    x: 110,
    y: 121,
  });
});

test("a full title goes above its node only when there is no room below", () => {
  const place = (y: number) =>
    placeFullTitle({ x: 100, y }, 280, layout, size).y;

  expect(place(267)).toBe(288);
  expect(place(268)).toBe(247);
});

test("a full title wider than the graph starts at the left edge", () => {
  expect(placeFullTitle({ x: 100, y: 100 }, 500, layout, size).x).toBe(10);
});

test("a full title's panel never crosses an edge of the graph", async () => {
  const halfPanelHeight = 11.5;

  await fc.assert(
    fc.property(
      fc.integer({ min: 12, max: 388 }),
      fc.integer({ min: 12, max: 288 }),
      fc.integer({ min: 0, max: 380 }),
      (x, y, width) => {
        const place = placeFullTitle({ x, y }, width, layout, size);
        expect(place.x).toBeGreaterThanOrEqual(10);
        expect(place.x + width).toBeLessThanOrEqual(390);
        expect(place.y - halfPanelHeight).toBeGreaterThanOrEqual(0);
        expect(place.y + halfPanelHeight).toBeLessThanOrEqual(300);
      },
    ),
    { examples: [[100, 269, 280]] },
  );
});
