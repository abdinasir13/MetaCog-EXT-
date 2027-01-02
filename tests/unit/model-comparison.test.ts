import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { checkFingerprint, downloadFiles } from "../../model/download.ts";
import { pageText } from "../../src/domain/page-text.ts";
import { addSameSite } from "../../src/domain/same-site.ts";
import type { SessionPage } from "../../src/domain/session.ts";
import { findTypical, howAlikeVectors } from "../../src/domain/vectors.ts";
import { scoreSession } from "../model-comparison/scoring.ts";
import {
  bestTrial,
  scoreOnUnseenSessions,
} from "../model-comparison/settings.ts";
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
    findTypical([], 0),
  );

  expect(howAlike(0, 1)).toBeCloseTo(1);
  expect(howAlike(0, 2)).toBeCloseTo(0);
  expect(howAlike(0, 3)).toBe(0);
});

test("removing what's typical leaves only what sets pages apart", () => {
  const first = Float32Array.of(3, 1);
  const second = Float32Array.of(3, -1);

  const howAlike = howAlikeVectors(
    [first, second],
    findTypical([first, second], 0),
  );

  expect(howAlike(0, 1)).toBeCloseTo(-1);
});

test("the directions in which typical pages differ most are removed, biggest first", () => {
  const typicalPages = [
    Float32Array.of(5, 9, 0, 0),
    Float32Array.of(5, -9, 0, 0),
    Float32Array.of(5, 0, 4, 0),
    Float32Array.of(5, 0, -4, 0),
    Float32Array.of(5, 0, 0, 1),
    Float32Array.of(5, 0, 0, -1),
  ];
  const pages = [Float32Array.of(5, 8, 3, 1), Float32Array.of(5, 8, -3, 1)];
  const alikeWithout = (directionsRemoved: number) =>
    howAlikeVectors(pages, findTypical(typicalPages, directionsRemoved))(0, 1);

  expect(alikeWithout(0)).toBeCloseTo((64 - 9 + 1) / (64 + 9 + 1));
  expect(alikeWithout(1)).toBeCloseTo((-9 + 1) / (9 + 1));
  expect(alikeWithout(2)).toBeCloseTo(1);
  expect(alikeWithout(3)).toBeCloseTo(0);
});

test("pages on the same site are more alike, but searches on the same engine aren't", () => {
  const pages = [
    "https://docs.example/plan",
    "https://docs.example/budget",
    "https://mail.example/inbox",
    "https://www.google.com/search?q=trains",
    "https://www.google.com/search?q=bees",
  ].map((address) => ({ address }));

  const howAlike = addSameSite(() => 0.1, pages, 0.4);

  expect(howAlike(0, 1)).toBeCloseTo(0.5);
  expect(howAlike(0, 2)).toBe(0.1);
  expect(howAlike(3, 4)).toBe(0.1);
});

test("pages without a site name, such as blank pages and files, aren't on the same site", () => {
  const pages = ["about:blank", "about:blank", "file:///a.pdf", ""].map(
    (address) => ({ address }),
  );

  const howAlike = addSameSite(() => 0.1, pages, 0.4);

  expect(howAlike(0, 1)).toBe(0.1);
  expect(howAlike(0, 2)).toBe(0.1);
  expect(howAlike(3, 3)).toBe(0.1);
});

test("a page whose address is missing or badly encoded is still compared", () => {
  const withAddress = (address: string) =>
    pageText({ title: "Timetable", address }, "title and address");

  expect(withAddress("")).toBe("Timetable");
  expect(withAddress("https://rail.example/100%/routes")).toBe(
    "Timetable rail routes",
  );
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
    { ...page("https://www.google.com/search?q=trip"), opened: "searched" },
    { ...page("https://b.example/"), opened: "link", fromPage: 1 },
  ];
  const nothingAlike = () => 0;

  expect(scoreSession(pages, nothingAlike, 0.5, "with links")).toBe(1);
  expect(scoreSession(pages, nothingAlike, 0.5, "without links")).toBe(0.5);
});

test("scoring puts an unmatched page with the next tab, but not an unmatched search", () => {
  const search = {
    ...page("https://www.google.com/search?q=trip"),
    opened: "searched",
  } as const;
  const typed = { ...page("https://a.example/"), opened: "typed" } as const;
  const nothingAlike = () => 0;

  expect(
    scoreSession([typed, search], nothingAlike, 0.5, "without links"),
  ).toBe(1);
  expect(
    scoreSession([search, typed], nothingAlike, 0.5, "without links"),
  ).toBe(0.5);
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

test("a model file that's already downloaded isn't downloaded again, but its fingerprint is still checked", async () => {
  const folder = await mkdtemp(join(tmpdir(), "model-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  await writeFile(join(folder, "model.onnx"), "bees");
  const url = "https://models.invalid/model.onnx";
  const bees =
    "23da0d3b0b5aa5ee43ba33f15f971ee4cf32afd1b27ad901863346ba9dd06966";

  await expect(
    downloadFiles([{ url, sha256: bees }], folder),
  ).resolves.toBeUndefined();
  await expect(downloadFiles([{ url, sha256: "abc" }], folder)).rejects.toThrow(
    `${url} has changed`,
  );
});

function page(address: string) {
  return { title: "Page", address, realTask: "Trip" };
}
