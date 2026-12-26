import { expect, test } from "vitest";
import { parseSession } from "../../src/session.ts";

const typed = {
  title: "Vienna guide",
  address: "https://guide.example/vienna",
  realTask: "Vienna trip",
  opened: "typed",
};
const searched = {
  title: "night train - Search",
  address: "https://search.example/?q=night+train",
  realTask: "Vienna trip",
  opened: "searched",
};
const linked = {
  title: "Night trains",
  address: "https://rail.example/night",
  realTask: "Vienna trip",
  opened: "link",
  fromPage: 2,
};

test("a session gives its pages in order, with how each was opened", () => {
  const pages = [typed, searched, linked, { ...linked, fromPage: 1 }];

  expect(parseSession(sessionText(pages))).toEqual(pages);
});

test("a page may have an empty title", () => {
  const page = { ...typed, title: "" };

  expect(parseSession(sessionText([page]))).toEqual([page]);
});

test.each([
  ["title", undefined, '"title" must be text'],
  ["title", 7, '"title" must be text'],
  ["address", undefined, '"address" must be a full web address'],
  ["address", 7, '"address" must be a full web address'],
  ["address", "rail.example", '"address" must be a full web address'],
  ["realTask", undefined, '"realTask" must be text that isn\'t blank'],
  ["realTask", 7, '"realTask" must be text that isn\'t blank'],
  ["realTask", " ", '"realTask" must be text that isn\'t blank'],
  ["opened", undefined, '"opened" must be "typed", "searched", or "link"'],
  ["opened", "clicked", '"opened" must be "typed", "searched", or "link"'],
  ["fromPage", undefined, '"fromPage" must be the number of an earlier page'],
  ["fromPage", "2", '"fromPage" must be the number of an earlier page'],
  ["fromPage", 1.5, '"fromPage" must be the number of an earlier page'],
  ["fromPage", 0, '"fromPage" must be the number of an earlier page'],
  ["fromPage", 3, '"fromPage" must be the number of an earlier page'],
  ["fromPage", 4, '"fromPage" must be the number of an earlier page'],
  [
    "tab",
    7,
    'can only have "title", "address", "realTask", "opened", and "fromPage"',
  ],
])("a page whose %s is %j is rejected", (field, value, problem) => {
  const pages = [typed, searched, { ...linked, [field]: value }, typed];

  expect(errorFrom(sessionText(pages))).toBe(`Page 3: ${problem}`);
});

test.each([typed, searched])(
  "a $opened page that names a page it came from is rejected",
  (page) => {
    const pages = [typed, { ...page, fromPage: 1 }];

    expect(errorFrom(sessionText(pages))).toBe(
      'Page 2: only a page opened by a link can have "fromPage"',
    );
  },
);

test.each(["Night trains", "7", "null", "[]", ""])(
  "a line that is %j instead of a page is rejected without repeating it",
  (line) => {
    const text = [JSON.stringify(typed), line, JSON.stringify(typed)].join(
      "\n",
    );

    expect(errorFrom(text)).toBe("Page 2: must be one JSON object on one line");
  },
);

test.each(["", "\n"])("a session that is only %j is rejected", (text) => {
  expect(errorFrom(text)).toBe("The session has no pages");
});

function sessionText(pages: readonly object[]): string {
  return pages.map((page) => `${JSON.stringify(page)}\n`).join("");
}

function errorFrom(text: string): unknown {
  try {
    return parseSession(text);
  } catch (error) {
    return error instanceof Error ? error.message : error;
  }
}
