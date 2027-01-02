import { searchText } from "./search.ts";

export type PageVisit = {
  address: string;
  reachedBy: string;
  details: readonly string[];
};
export type TabArrival =
  | { how: "typed" | "back or forward"; tabId: number }
  | { how: "opened by link"; tabId: number; fromTabId: number };

const typedInAddressBar = [
  "typed",
  "generated",
  "keyword",
  "keyword_generated",
];

export function isBackOrForward({
  details,
}: Pick<PageVisit, "details">): boolean {
  return details.includes("forward_back");
}

export function isTyped({ address, reachedBy, details }: PageVisit): boolean {
  if (isBackOrForward({ details })) return false;
  const isSearchForm =
    reachedBy === "form_submit" && searchText(address) !== undefined;
  return typedInAddressBar.includes(reachedBy) || isSearchForm;
}
