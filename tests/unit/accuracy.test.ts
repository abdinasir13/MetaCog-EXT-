import * as fc from "fast-check";
import { expect, test } from "vitest";
import { accuracy, type ScoredPage } from "../../src/domain/accuracy.ts";
import { stopSimplifyingAfterFiveSeconds } from "../time-limit.ts";

test("perfect tasks score 100%, whatever they're called", () => {
  const pages = Array.from({ length: 50 }, (_, index) => ({
    realTask: `Real task ${String(index % 5)}`,
    task: `Found task ${String(index % 5)}`,
  }));

  expect(accuracy(pages)).toBe(1);
});

test("one giant task counts for only one of 5 real tasks", () => {
  const pages = Array.from({ length: 50 }, (_, index) => ({
    realTask: `Real task ${String(index % 5)}`,
    task: "All",
  }));

  expect(accuracy(pages)).toBe(0.2);
});

test("a task for every page counts one page for each of 5 real tasks", () => {
  const pages = Array.from({ length: 50 }, (_, index) => ({
    realTask: `Real task ${String(index % 5)}`,
    task: `Page ${String(index)}`,
  }));

  expect(accuracy(pages)).toBe(0.1);
});

test("a real task split in two counts only its larger part", () => {
  const pages = [
    ...repeatedPage(6, { realTask: "Trip", task: "A" }),
    ...repeatedPage(4, { realTask: "Trip", task: "B" }),
  ];

  expect(accuracy(pages)).toBe(0.6);
});

test("matching the largest overlap first doesn't lower the score", () => {
  const pages = [
    ...repeatedPage(5, { realTask: "Trip", task: "A" }),
    ...repeatedPage(4, { realTask: "Trip", task: "B" }),
    ...repeatedPage(4, { realTask: "Work", task: "A" }),
  ];

  expect(accuracy(pages)).toBe(8 / 13);
});

test("a task shared by two real tasks counts for the one with more pages", () => {
  const pages = [
    ...repeatedPage(1, { realTask: "Trip", task: "A" }),
    ...repeatedPage(2, { realTask: "Work", task: "A" }),
  ];

  expect(accuracy(pages)).toBe(2 / 3);
});

test("one page scores 100%", () => {
  expect(accuracy([{ realTask: "Trip", task: "A" }])).toBe(1);
});

test("no pages can't be scored", () => {
  expect(() => accuracy([])).toThrow("There are no pages to score");
});

test("300 pages in 300 real tasks can be scored", () => {
  const pages = Array.from({ length: 300 }, (_, index) => ({
    realTask: String(index),
    task: String(index % 150),
  }));

  expect(accuracy(pages)).toBe(0.5);
});

test("no other one-to-one matching gives a higher score", async () => {
  const mostCorrectPages = (pages: readonly ScoredPage[]): number => {
    if (pages.length === 0) return 0;
    const [{ realTask }] = pages;
    const inRealTask = pages.filter((page) => page.realTask === realTask);
    const others = pages.filter((page) => page.realTask !== realTask);
    const ifUnmatched = mostCorrectPages(others);
    const ifMatched = [...new Set(pages.map(({ task }) => task))].map(
      (chosen) =>
        inRealTask.filter(({ task }) => task === chosen).length +
        mostCorrectPages(others.filter(({ task }) => task !== chosen)),
    );
    return Math.max(ifUnmatched, ...ifMatched);
  };

  await fc.assert(
    fc.property(sessionsUpTo(20, { taskCount: 5 }), (pages) => {
      expect(accuracy(pages)).toBe(mostCorrectPages(pages) / pages.length);
    }),
    { numRuns: 2000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("the score is always above 0% and at most 100%", async () => {
  await fc.assert(
    fc.property(sessionsUpTo(60, { taskCount: 12 }), (pages) => {
      const score = accuracy(pages);

      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(1);
    }),
    { numRuns: 2000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

test("renaming or reordering tasks doesn't change the score", async () => {
  const sessionAndReordered = sessionsUpTo(60, { taskCount: 12 }).chain(
    (pages) =>
      fc.tuple(
        fc.constant(pages),
        fc.shuffledSubarray(pages, { minLength: pages.length }),
      ),
  );

  await fc.assert(
    fc.property(sessionAndReordered, ([pages, reordered]) => {
      const renamed = reordered.map(({ realTask, task }) => ({
        realTask,
        task: `Renamed ${task}`,
      }));

      expect(accuracy(renamed)).toBe(accuracy(pages));
    }),
    { numRuns: 2000, plugins: [stopSimplifyingAfterFiveSeconds] },
  );
});

function repeatedPage(count: number, page: ScoredPage): ScoredPage[] {
  return Array.from({ length: count }, () => page);
}

function sessionsUpTo(
  pageCount: number,
  { taskCount }: { taskCount: number },
): fc.Arbitrary<ScoredPage[]> {
  const name = fc.nat({ max: taskCount - 1 }).map(String);
  return fc.array(fc.record({ realTask: name, task: name }), {
    minLength: 1,
    maxLength: pageCount,
  });
}
