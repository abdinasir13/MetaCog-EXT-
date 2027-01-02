import { expect, test } from "vitest";
import { isBackOrForward, isTyped } from "../../src/domain/page-visit.ts";

const page = "https://rail.example/";
const search = "https://duckduckgo.com/?q=trains";

test.each([
  [["forward_back"], true],
  [["from_address_bar", "forward_back"], true],
  [["client_redirect"], false],
  [[], false],
])("a visit with the details %j goes back or forward: %s", (details, goes) => {
  expect(isBackOrForward({ details })).toBe(goes);
});

test.each([
  ["typing an address", "typed", [], page, true],
  ["typing a search in the address bar", "generated", [], search, true],
  ["a site's keyword in the address bar", "keyword", [], page, true],
  ["a keyword's search", "keyword_generated", [], page, true],
  [
    "typing a search on a search engine's page",
    "form_submit",
    [],
    search,
    true,
  ],
  [
    "typing an address that redirects",
    "typed",
    ["server_redirect"],
    page,
    true,
  ],
  ["clicking a link", "link", [], page, false],
  ["clicking a link to a search", "link", [], search, false],
  ["sending another form", "form_submit", [], page, false],
  ["a page that sends the tab on", "link", ["client_redirect"], page, false],
  ["going back to a typed page", "typed", ["forward_back"], page, false],
  [
    "going back to a typed search",
    "generated",
    ["forward_back"],
    search,
    false,
  ],
  ["reloading", "reload", [], page, false],
  [
    "reloading from the address bar",
    "reload",
    ["from_address_bar"],
    page,
    false,
  ],
  ["opening a bookmark", "auto_bookmark", [], page, false],
  ["starting the browser", "start_page", [], page, false],
])(
  "%s (%s %j %s) counts as typed: %s",
  (_, reachedBy, details, address, typed) => {
    expect(isTyped({ address, reachedBy, details })).toBe(typed);
  },
);
