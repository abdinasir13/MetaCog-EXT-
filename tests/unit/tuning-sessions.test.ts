import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { searchText } from "../../src/domain/search.ts";
import { parseSession, type SessionPage } from "../../src/domain/session.ts";
import { publicSites } from "../public-sites.ts";

const folder = join(import.meta.dirname, "../sessions/tuning");
const names = [
  "analyst",
  "chemist",
  "designer",
  "developer",
  "event-organizer",
  "firmware-developer",
  "history-journalist",
  "homeowner",
  "investment-analyst",
  "linguist",
  "open-source-maintainer",
  "researcher",
  "security-engineer",
  "teacher",
  "transport-analyst",
] as const;

test("there are 15 tuning sessions", () => {
  const files = readdirSync(folder);

  expect(files.toSorted()).toEqual(names.map((name) => `${name}.jsonl`));
});

test.each(names)("the %s session is valid, with about 50 pages", (name) => {
  const { length } = pagesOf(name);

  expect(length).toBeGreaterThanOrEqual(45);
  expect(length).toBeLessThanOrEqual(55);
});

test.each(names)("the %s session switches between several tasks", (name) => {
  const visits = pagesOf(name)
    .map(({ realTask }) => realTask)
    .filter((realTask, index, all) => realTask !== all[index - 1]);
  const switches = visits.length - 1;
  const realTasks = new Set(visits);
  const revisited = [...realTasks].filter(
    (realTask) => visits.indexOf(realTask) !== visits.lastIndexOf(realTask),
  );

  expect(realTasks.size).toBeGreaterThanOrEqual(4);
  expect(switches).toBeGreaterThanOrEqual(10);
  expect(revisited.length).toBeGreaterThanOrEqual(3);
});

test.each(names)(
  "the %s session has searches, links, and typed addresses",
  (name) => {
    const pages = pagesOf(name);
    const count = (opened: SessionPage["opened"]) =>
      pages.filter((page) => page.opened === opened).length;

    expect(count("searched")).toBeGreaterThanOrEqual(5);
    expect(count("typed")).toBeGreaterThanOrEqual(5);
    expect(count("link")).toBeGreaterThanOrEqual(10);
  },
);

test.each(names)(
  "every searched page in the %s session has search text, and no other page does",
  (name) => {
    const wrong = pagesOf(name).filter(
      ({ address, opened }) =>
        (opened === "searched") !== (searchText(address) !== undefined),
    );

    expect(wrong).toEqual([]);
  },
);

test.each(names)("the %s session has some vague titles", (name) => {
  const vagueTitles = [
    "",
    "Checkout",
    "Dashboard",
    "Documents",
    "Home",
    "Inbox",
    "Log in",
    "Messages",
    "My account",
    "New chat",
    "Results",
    "Settings",
    "Sign in",
    "Untitled document",
    "Untitled map",
    "Untitled presentation",
    "Untitled spreadsheet",
    "Your basket",
  ];
  const withoutCountOrApp = (title: string) =>
    title.replace(/ \(\d+\)/, "").replace(/ - (Gmail|Google \w+)$/, "");

  const vague = pagesOf(name).filter(({ title }) =>
    vagueTitles.includes(withoutCountOrApp(title)),
  );

  expect(vague.length).toBeGreaterThanOrEqual(3);
});

test.each(names)("a link in the %s session stays in its task", (name) => {
  const pages = pagesOf(name);

  const strays = pages.filter(
    (page) =>
      page.opened === "link" &&
      page.realTask !== pages[page.fromPage - 1].realTask,
  );

  expect(strays).toEqual([]);
});

test.each(names)(
  "every page in the %s session is on an invented site or a listed public one",
  (name) => {
    const otherSites = pagesOf(name).filter(({ address }) => {
      const { protocol, hostname } = new URL(address);
      const allowed =
        hostname.endsWith(".example") || publicSites.includes(hostname);
      return protocol !== "https:" || !allowed;
    });

    expect(otherSites).toEqual([]);
  },
);

test.each(names)(
  "the %s session uses only the characters of English text",
  (name) => {
    const foreign = pagesOf(name).filter(
      ({ title, address, realTask }) =>
        !/^[\x20-\x7e·–—’…]*$/.test(
          title + decodeURIComponent(address) + realTask,
        ),
    );

    expect(foreign).toEqual([]);
  },
);

function pagesOf(name: (typeof names)[number]): SessionPage[] {
  return parseSession(readFileSync(join(folder, `${name}.jsonl`), "utf8"));
}
