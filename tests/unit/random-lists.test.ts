import * as fc from "fast-check";
import { expect, test } from "vitest";

test("random lists get as long as they're allowed to", async () => {
  const lists = await fc.sample(fc.array(fc.nat(), { maxLength: 60 }), {
    numRuns: 2000,
  });

  expect(Math.max(...lists.map(({ length }) => length))).toBe(60);
});
