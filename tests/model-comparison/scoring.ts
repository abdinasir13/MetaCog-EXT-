import { accuracy } from "../../src/domain/accuracy.ts";
import { groupTabs } from "../../src/domain/grouping.ts";
import { searchText } from "../../src/domain/search.ts";
import type { SessionPage } from "../../src/domain/session.ts";
import type { HowAlike } from "./candidates.ts";

export type Links = "with links" | "without links";

export function scoreSession(
  pages: readonly SessionPage[],
  howAlike: HowAlike,
  closeEnough: number,
  links: Links,
): number {
  const tabs = pages.map((page, id) => ({
    id,
    isSearch: searchText(page.address) !== undefined,
    linkedFromTabId:
      links === "with links" && page.opened === "link"
        ? page.fromPage - 1
        : undefined,
  }));
  const tasks = groupTabs(tabs, howAlike, closeEnough);
  return accuracy(
    pages.map(({ realTask }, id) => ({
      realTask,
      task: String(tasks.findIndex(({ tabIds }) => tabIds.includes(id))),
    })),
  );
}
