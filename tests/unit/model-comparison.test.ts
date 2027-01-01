import { expect, test } from "vitest";
import type { SessionPage } from "../../src/domain/session.ts";
import { checkFingerprint } from "../model-comparison/download.ts";
import { pageText } from "../model-comparison/page-text.ts";
import { scoreSession } from "../model-comparison/scoring.ts";
import {
  bestTrial,
  scoreOnUnseenSessions,
} from "../model-comparison/settings.ts";
import { howAlikeVectors } from "../model-comparison/vectors.ts";
import { compareWords } from "../model-comparison/words.ts";

test("pages with the same words are fully alike, and pages with no shared words aren't alike", async () => {
  const howAlike = await compareWords([
    "Night trains",
    "TRAINS, night",
    "Bees",
  ]);

  expect(howAlike(0, 1)).toBeCloseTo(1);
  expect(howAlike(0, 2)).toBe(0);
});

test("a page with no words isn't like any page, even another with no words", async () => {
  const howAlike = await compareWords(["", "Bees", ""]);

  expect(howAlike(0, 1)).toBe(0);
  expect(howAlike(0, 2)).toBe(0);
});

test("vectors are alike by direction, not length, and an empty one isn't like any", () => {
  const howAlike = howAlikeVectors(
    [
      Float32Array.of(1, 0),
      Float32Array.of(5, 0),
      Float32Array.of(0, 2),
      Float32Array.of(0, 0),
    ],
    [],
  );

  expect(howAlike(0, 1)).toBeCloseTo(1);
  expect(howAlike(0, 2)).toBeCloseTo(0);
  expect(howAlike(0, 3)).toBe(0);
});

test("removing what's typical leaves only what sets pages apart", () => {
  const first = Float32Array.of(3, 1);
  const second = Float32Array.of(3, -1);

  const howAlike = howAlikeVectors([first, second], [first, second]);

  expect(howAlike(0, 1)).toBeCloseTo(-1);
});

test("a search is compared by its search text alone", () => {
  const page = {
    title: "night trains - Google Search",
    address: "https://www.google.com/search?q=night+trains",
  };

  expect(pageText(page, "title and address")).toBe("night trains");
});

test("any other page is compared by its title, or its site and address too", () => {
  const page = {
    title: "Timetable",
    address: "https://www.rail.example/routes/vienna-graz?day=2",
  };

  expect(pageText(page, "title")).toBe("Timetable");
  expect(pageText(page, "title and site")).toBe("Timetable rail");
  expect(pageText(page, "title and address")).toBe(
    "Timetable rail routes vienna graz",
  );
});

test("a linked page joins its source's task only when scoring with links", () => {
  const pages: SessionPage[] = [
    { ...page("https://a.example/"), opened: "typed" },
    { ...page("https://b.example/"), opened: "link", fromPage: 1 },
  ];
  const nothingAlike = () => 0;

  const withLinks = scoreSession(pages, nothingAlike, 0.5, {
    rule: "current rule",
    links: "with links",
  });
  const withoutLinks = scoreSession(pages, nothingAlike, 0.5, {
    rule: "current rule",
    links: "without links",
  });

  expect(withLinks).toBe(1);
  expect(withoutLinks).toBe(0.5);
});

test("two tasks become one when a later page makes them alike, but only when joining", () => {
  const pages: SessionPage[] = [
    { ...page("https://a.example/"), opened: "typed" },
    { ...page("https://b.example/"), opened: "typed" },
    { ...page("https://c.example/"), opened: "typed" },
  ];
  const alike = [
    [1, 0.4, 0.9],
    [0.4, 1, 0.8],
    [0.9, 0.8, 1],
  ];
  const howAlike = (one: number, other: number) => alike[one][other];

  const joining = scoreSession(pages, howAlike, 0.5, {
    rule: "joining similar tasks",
    links: "with links",
  });
  const current = scoreSession(pages, howAlike, 0.5, {
    rule: "current rule",
    links: "with links",
  });

  expect(joining).toBe(1);
  expect(current).toBeCloseTo(2 / 3);
});

test("joining leaves tasks apart while they're less alike than the limit", () => {
  const pages: SessionPage[] = [
    { ...page("https://a.example/"), opened: "typed", realTask: "Trip" },
    { ...page("https://b.example/"), opened: "typed", realTask: "Bees" },
  ];
  const justBelow = () => 0.49;

  const score = scoreSession(pages, justBelow, 0.5, {
    rule: "joining similar tasks",
    links: "with links",
  });

  expect(score).toBe(1);
});

test("the setting with the highest average score is chosen", () => {
  const best = bestTrial([
    { setting: "low", scores: [0.9, 0.1] },
    { setting: "high", scores: [0.6, 0.7] },
    { setting: "middle", scores: [0.6, 0.5] },
  ]);

  expect(best.setting).toBe("high");
});

test("each unseen session is scored with the setting chosen on the other sessions", () => {
  const score = scoreOnUnseenSessions([
    { setting: "good on the first", scores: [1, 0] },
    { setting: "good on the second", scores: [0.2, 0.8] },
  ]);

  expect(score).toBeCloseTo(0.1);
});

test("a downloaded file with the wrong fingerprint is rejected", () => {
  const file = { url: "https://models.example/model.onnx", sha256: "abc" };

  expect(() => {
    checkFingerprint(Uint8Array.of(1), file);
  }).toThrow("https://models.example/model.onnx has changed");
});

function page(address: string) {
  return { title: "Page", address, realTask: "Trip" };
}
