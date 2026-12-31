import { expect, test } from "vitest";
import { parseSession } from "../../src/domain/session.ts";

test("a session gives its pages in order, with how each was opened", () => {
  const pages = [
    page({ title: "Vienna guide", opened: "typed" }),
    page({ title: "night train - Search", opened: "searched" }),
    page({ title: "Night trains", opened: "link", fromPage: 2 }),
    page({ title: "Vienna hotels", opened: "link", fromPage: 1 }),
  ];

  expect(parseSession(sessionText(pages))).toEqual(pages);
});

test("a page may have an empty title", () => {
  const untitled = page({ title: "" });

  expect(parseSession(sessionText([untitled]))).toEqual([untitled]);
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
  const thirdPage = page({ opened: "link", fromPage: 2, [field]: value });
  const text = sessionText([page({}), page({}), thirdPage, page({})]);

  expect(() => parseSession(text)).toThrow(new Error(`Page 3: ${problem}`));
});

test.each([{ opened: "typed" }, { opened: "searched" }])(
  "a $opened page that names a page it came from is rejected",
  ({ opened }) => {
    const text = sessionText([page({}), page({ opened, fromPage: 1 })]);

    expect(() => parseSession(text)).toThrow(
      new Error('Page 2: only a page opened by a link can have "fromPage"'),
    );
  },
);

test.each(["Night trains", "7", "null", "[]", ""])(
  "a line that is %j instead of a page is rejected without repeating it",
  (line) => {
    const text = `${sessionText([page({})])}${line}\n${sessionText([page({})])}`;

    expect(() => parseSession(text)).toThrow(
      new Error("Page 2: must be one JSON object on one line"),
    );
  },
);

test.each(["", "\n"])("a session that is only %j is rejected", (text) => {
  expect(() => parseSession(text)).toThrow(
    new Error("The session has no pages"),
  );
});

function page(fields: object): object {
  return {
    title: "Night trains",
    address: "https://rail.example/night",
    realTask: "Vienna trip",
    opened: "typed",
    ...fields,
  };
}

function sessionText(pages: readonly object[]): string {
  return pages.map((page) => `${JSON.stringify(page)}\n`).join("");
}
