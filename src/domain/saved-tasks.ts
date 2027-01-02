import type { OpenTab } from "./graph.ts";
import { isObject } from "./session.ts";

export type SavedPage = { title: string; address: string } & (
  { state: "open"; tabId: number } | { state: "kept" }
);
export type SavedTask = {
  id: string;
  name: string;
  pages: readonly SavedPage[];
};
export type GoneTab =
  { how: "closed" | "window closed" } | { how: "replaced"; newTabId: number };

const savedVersion = 1;

export function toSaved(tasks: readonly SavedTask[], browserRunId: string) {
  return { version: savedVersion, browserRunId, tasks };
}

export function fromSaved(saved: unknown, browserRunId: string): SavedTask[] {
  if (!isObject(saved) || saved.version !== savedVersion) return [];
  if (!Array.isArray(saved.tasks)) return [];
  const entries: unknown[] = saved.tasks;
  const tasks = entries.filter(isSavedTask);
  const tabIdsAreCurrent =
    saved.browserRunId === browserRunId && !sharesTab(tasks);
  if (tabIdsAreCurrent) return tasks;
  return tasks.map((task) => ({ ...task, pages: task.pages.map(toKept) }));
}

export function matchTabs(
  tasks: readonly SavedTask[],
  tabs: readonly OpenTab[],
): SavedTask[] {
  const pages = tasks.flatMap((task) => task.pages);
  const unmatched = [...tabs];
  const tabOfPage = new Map<SavedPage, OpenTab>();
  for (const belongs of [isSameTab, isSamePage, hasSameAddress]) {
    for (const page of pages) {
      if (tabOfPage.has(page)) continue;
      const index = unmatched.findIndex((tab) => belongs(page, tab));
      if (index === -1) continue;
      tabOfPage.set(page, unmatched[index]);
      unmatched.splice(index, 1);
    }
  }
  return tasks.map((task) => ({
    ...task,
    pages: task.pages.map((page) => {
      const tab = tabOfPage.get(page);
      return tab ? toOpen(tab) : page;
    }),
  }));
}

export function removeTabs(
  tasks: readonly SavedTask[],
  goneTabs: ReadonlyMap<number, GoneTab>,
): SavedTask[] {
  return tasks
    .map((task) => ({
      ...task,
      pages: task.pages.flatMap((page) => {
        const gone =
          page.state === "open" ? goneTabs.get(page.tabId) : undefined;
        switch (gone?.how) {
          case undefined:
            return [page];
          case "closed":
            return [];
          case "window closed":
            return [toKept(page)];
          case "replaced":
            return [{ ...page, tabId: gone.newTabId }];
        }
      }),
    }))
    .filter(({ pages }) => pages.length > 0);
}

function isSameTab(page: SavedPage, tab: OpenTab): boolean {
  return page.state === "open" && page.tabId === tab.id;
}

function isSamePage(page: SavedPage, tab: OpenTab): boolean {
  return hasSameAddress(page, tab) && page.title === tab.title;
}

function hasSameAddress(page: SavedPage, tab: OpenTab): boolean {
  return page.state === "kept" && page.address === tab.address;
}

function toOpen({ id, title, address }: OpenTab): SavedPage {
  return { state: "open", tabId: id, title, address };
}

function toKept({ title, address }: SavedPage): SavedPage {
  return { state: "kept", title, address };
}

function sharesTab(tasks: readonly SavedTask[]): boolean {
  const tabIds = tasks.flatMap(({ pages }) =>
    pages.flatMap((page) => (page.state === "open" ? [page.tabId] : [])),
  );
  return new Set(tabIds).size < tabIds.length;
}

function isSavedTask(value: unknown): value is SavedTask {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    Array.isArray(value.pages) &&
    value.pages.length > 0 &&
    value.pages.every(isSavedPage)
  );
}

function isSavedPage(value: unknown): value is SavedPage {
  return (
    isObject(value) &&
    typeof value.title === "string" &&
    typeof value.address === "string" &&
    (value.state === "kept" ||
      (value.state === "open" && Number.isInteger(value.tabId)))
  );
}
