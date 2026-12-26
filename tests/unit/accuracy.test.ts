import * as fc from "fast-check";
import { expect, test } from "vitest";
import { accuracy, type ScoredPage } from "../../src/accuracy.ts";

const thousandsOfSessions = {
  numRuns: 2000,
  plugins: [fc.interruptAfterTimeLimit(5000, { failOnInterrupt: true })],
};
const fiftyPages = Array.from({ length: 50 }, (_, index) => ({
  realTask: `Real task ${String(index % 5)}`,
  page: `Page ${String(index)}`,
}));

function sessionsUpTo(maxLength: number, taskCount: number) {
  const name = fc.nat({ max: taskCount - 1 }).map(String);
  return fc.array(fc.record({ realTask: name, task: name }), {
    minLength: 1,
    maxLength,
  });
}

test("perfect tasks score 100%, whatever they're called", () => {
  const pages = fiftyPages.map(({ realTask }) => ({
    realTask,
    task: `Found ${realTask}`,
  }));

  expect(accuracy(pages)).toBe(1);
});

test("one giant task counts for only one of 5 real tasks", () => {
  const pages = fiftyPages.map(({ realTask }) => ({ realTask, task: "All" }));

  expect(accuracy(pages)).toBe(0.2);
});

test("a task for every page counts one page for each of 5 real tasks", () => {
  const pages = fiftyPages.map(({ realTask, page }) => ({
    realTask,
    task: page,
  }));

  expect(accuracy(pages)).toBe(0.1);
});

test("a real task split in two counts only its larger part", () => {
  const pages = [...pagesIn("Trip", "A", 6), ...pagesIn("Trip", "B", 4)];

  expect(accuracy(pages)).toBe(0.6);
});

test("matching the largest overlap first doesn't lower the score", () => {
  const pages = [
    ...pagesIn("Trip", "A", 5),
    ...pagesIn("Trip", "B", 4),
    ...pagesIn("Work", "A", 4),
  ];

  expect(accuracy(pages)).toBe(8 / 13);
});

test("a task shared by two real tasks counts for the one with more pages", () => {
  const pages = [...pagesIn("Trip", "A", 1), ...pagesIn("Work", "A", 2)];

  expect(accuracy(pages)).toBe(2 / 3);
});

test("one page scores 100%", () => {
  expect(accuracy(pagesIn("Trip", "A", 1))).toBe(1);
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
  await fc.assert(
    fc.property(sessionsUpTo(20, 5), (pages) => {
      expect(accuracy(pages)).toBe(bestOfEveryMatching(pages) / pages.length);
    }),
    thousandsOfSessions,
  );
});

test("the score is always above 0% and at most 100%", async () => {
  await fc.assert(
    fc.property(sessionsUpTo(60, 12), (pages) => {
      const score = accuracy(pages);

      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(1);
    }),
    thousandsOfSessions,
  );
});

test("renaming or reordering tasks doesn't change the score", async () => {
  const sessionAndReordered = sessionsUpTo(60, 12).chain((pages) =>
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
    thousandsOfSessions,
  );
});

function pagesIn(realTask: string, task: string, count: number): ScoredPage[] {
  return Array.from({ length: count }, () => ({ realTask, task }));
}

function bestOfEveryMatching(pages: readonly ScoredPage[]): number {
  const [first] = pages;
  if (pages.length === 0) return 0;
  const others = pages.filter(({ realTask }) => realTask !== first.realTask);
  const tasks = new Set(pages.map(({ task }) => task));
  const scores = [...tasks].map((chosen) => {
    const matched = pages.filter(
      ({ realTask, task }) => realTask === first.realTask && task === chosen,
    );
    const left = others.filter(({ task }) => task !== chosen);
    return matched.length + bestOfEveryMatching(left);
  });
  const leftUnmatched = bestOfEveryMatching(others);
  return Math.max(leftUnmatched, ...scores);
}
