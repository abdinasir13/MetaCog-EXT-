import * as fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance"] });
});

afterEach(() => {
  vi.useRealTimers();
});

test("a passing random test finishes every run, however slow the computer is", async () => {
  let runs = 0;

  await fc.assert(
    fc.property(fc.nat(), () => {
      vi.advanceTimersByTime(1000);
      runs += 1;
    }),
    { numRuns: 3000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );

  expect(runs).toBe(3000);
});

test("a failing random test looks for a simpler example for 5 seconds after the first failure", async () => {
  const triedAt: number[] = [];

  const randomTest = fc.assert(
    fc.property(fc.nat(), (number) => {
      vi.advanceTimersByTime(1000);
      triedAt.push(performance.now());
      expect(number).toBeLessThan(1000);
    }),
    { examples: [[1_000_000]], plugins: [stopSimplifyingAfterFiveSeconds] },
  );

  await expect(randomTest).rejects.toThrow("Property failed");
  expect(triedAt.map((time) => time - triedAt[0])).toEqual([
    0, 1000, 2000, 3000, 4000, 5000,
  ]);
});

test("a failure found late still gets a simpler example", async () => {
  const randomTest = fc.assert(
    fc.property(fc.nat(), (number) => {
      if (number === 1000) vi.advanceTimersByTime(60_000);
      expect(number).toBeLessThan(0);
    }),
    { examples: [[1000]], plugins: [stopSimplifyingAfterFiveSeconds] },
  );

  await expect(randomTest).rejects.toThrow("Counterexample: [0]");
});

test("values that a random test leaves out don't count as a failure", async () => {
  let runs = 0;

  await fc.assert(
    fc.property(fc.nat(), (number) => {
      vi.advanceTimersByTime(1000);
      fc.pre(number % 2 === 0);
      runs += 1;
    }),
    { numRuns: 100, plugins: [stopSimplifyingAfterFiveSeconds] },
  );

  expect(runs).toBe(100);
});
