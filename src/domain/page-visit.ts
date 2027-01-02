import { searchText } from "./search.ts";

export type PageVisit = {
  address: string;
  reachedBy: string;
  details: readonly string[];
};
export type TabArrival =
  | { how: "typed"; tabId: number }
  | { how: "opened by link"; tabId: number; fromTabId: number };

const typedInAddressBar = [
  "typed",
  "generated",
  "keyword",
  "keyword_generated",
];

export function isTyped({ address, reachedBy, details }: PageVisit): boolean {
  if (details.includes("forward_back")) return false;
  const isSearchForm =
    reachedBy === "form_submit" && searchText(address) !== undefined;
  return typedInAddressBar.includes(reachedBy) || isSearchForm;
}
