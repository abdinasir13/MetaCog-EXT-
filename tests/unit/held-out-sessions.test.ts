import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseSession } from "../../src/domain/session.ts";

const folder = new URL("../held-out-sessions/", import.meta.url);
const sessionFiles = readdirSync(folder);

test("there are 5 held-out sessions", () => {
  expect(sessionFiles).toHaveLength(5);
});

test.each(sessionFiles)(
  "%s is valid, with about 50 pages and more than one task",
  (file) => {
    const pages = pagesIn(file);

    expect(pages.length).toBeGreaterThanOrEqual(45);
    expect(pages.length).toBeLessThanOrEqual(55);
    expect(new Set(pages.map(({ realTask }) => realTask)).size).toBeGreaterThan(
      1,
    );
  },
);

test.each(sessionFiles)(
  "%s keeps every link in the real task of the page it came from",
  (file) => {
    const pages = pagesIn(file);
    const strayLinks = pages.filter(
      (page) =>
        page.opened === "link" &&
        page.realTask !== pages[page.fromPage - 1].realTask,
    );

    expect(strayLinks).toEqual([]);
  },
);

test.each(sessionFiles)(
  "%s has only addresses on invented sites and listed public ones",
  (file) => {
    const publicSites = [
      "calendar.google.com",
      "docs.google.com",
      "duckduckgo.com",
      "en.wikipedia.org",
      "github.com",
      "mail.google.com",
      "stackoverflow.com",
      "www.bing.com",
      "www.google.com",
      "www.reddit.com",
      "www.youtube.com",
    ];

    const otherSites = pagesIn(file)
      .map(({ address }) => new URL(address).hostname)
      .filter((site) => !site.endsWith(".example"))
      .filter((site) => !publicSites.includes(site));

    expect(otherSites).toEqual([]);
  },
);

test.each(sessionFiles)("%s uses only English letters", (file) => {
  const otherLetters = pagesIn(file)
    .flatMap(({ title, realTask }) => [title, realTask])
    .filter((text) => /[^\P{L}A-Za-z]/u.test(text));

  expect(otherLetters).toEqual([]);
});

test("no page address or real task is in both the held-out and tuning sessions", () => {
  const tuningFolder = new URL("../sessions/tuning/", import.meta.url);
  const tuningPages = readdirSync(tuningFolder).flatMap((file) =>
    pagesIn(file, tuningFolder),
  );
  const tuningAddresses = new Set(tuningPages.map(({ address }) => address));
  const tuningTasks = new Set(tuningPages.map(({ realTask }) => realTask));
  const inBothSets = sessionFiles
    .flatMap((file) => pagesIn(file))
    .filter(
      ({ address, realTask }) =>
        tuningAddresses.has(address) || tuningTasks.has(realTask),
    );

  expect(tuningPages).not.toEqual([]);
  expect(inBothSets).toEqual([]);
});

test("only this test and the held-out score name the held-out sessions folder, which keeps it out of tuning", () => {
  const files = execFileSync(
    "git",
    [
      "grep",
      "--untracked",
      "--files-with-matches",
      "--fixed-strings",
      "held-out-sessions",
      "--",
      ":/",
      ":(top,exclude)*.md",
      ":(top,exclude)coverage/",
    ],
    { encoding: "utf8" },
  );

  expect(files.trimEnd().split("\n")).toEqual([
    "tests/model-comparison/score-held-out.ts",
    "tests/unit/held-out-sessions.test.ts",
  ]);
});

function pagesIn(file: string, from = folder) {
  return parseSession(readFileSync(new URL(file, from), "utf8"));
}
