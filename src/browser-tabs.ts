import { toOpenTabs, type ListedTab } from "./domain/graph.ts";
import type { PageToRead } from "./domain/page-text.ts";
import {
  isBackOrForward,
  isTyped,
  type TabArrival,
} from "./domain/page-visit.ts";
import type { GoneTab } from "./domain/saved-tasks.ts";
import { isObject } from "./domain/session.ts";
import { isTaskChange, type TaskChange } from "./domain/task-changes.ts";

export const graphPage = chrome.runtime.getURL("newtab.html");

export async function listOpenTabs(): Promise<ListedTab[]> {
  return toOpenTabs(await chrome.tabs.query({}));
}

export function onTabsChanged(listener: () => void): void {
  chrome.tabs.onCreated.addListener(listener);
  chrome.tabs.onUpdated.addListener(listener);
  chrome.tabs.onReplaced.addListener(listener);
  chrome.tabs.onRemoved.addListener(listener);
}

export function onTabGone(
  listener: (tabId: number, gone: GoneTab) => void,
): void {
  chrome.tabs.onRemoved.addListener((tabId, { isWindowClosing }) => {
    listener(tabId, { how: isWindowClosing ? "window closed" : "closed" });
  });
  chrome.tabs.onReplaced.addListener((newTabId, tabId) => {
    listener(tabId, { how: "replaced", newTabId });
  });
}

export function onTabArrived(listener: (arrival: TabArrival) => void): void {
  chrome.webNavigation.onCommitted.addListener((visit) => {
    const { tabId, frameId, documentLifecycle, url } = visit;
    if (frameId !== 0 || documentLifecycle !== "active") return;
    const { transitionType: reachedBy, transitionQualifiers: details } = visit;
    if (isTyped({ address: url, reachedBy, details })) {
      listener({ how: "typed", tabId });
    }
    if (isBackOrForward({ details })) {
      listener({ how: "back or forward", tabId });
    }
  });
  chrome.webNavigation.onCreatedNavigationTarget.addListener(
    ({ tabId, sourceTabId: fromTabId }) => {
      listener({ how: "opened by link", tabId, fromTabId });
    },
  );
}

export function onExtensionStarted(listener: () => void): void {
  chrome.runtime.onStartup.addListener(listener);
  chrome.runtime.onInstalled.addListener(listener);
}

export async function selectTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.update(tabId, { active: true });
  if (tab) await chrome.windows.update(tab.windowId, { focused: true });
}

export async function openTab(address: string): Promise<number | undefined> {
  const { id } = await chrome.tabs.create({ url: address });
  return id;
}

export async function sendTaskChange(taskChange: TaskChange): Promise<void> {
  await chrome.runtime.sendMessage({ taskChange });
}

export function onTaskChange(
  save: (change: TaskChange) => Promise<void>,
): void {
  chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
    if (!isObject(message) || !isTaskChange(message.taskChange)) return false;
    void save(message.taskChange).then(() => {
      reply({ saved: true });
    });
    return true;
  });
}

export function onPagesToCompare(
  compare: (pages: readonly PageToRead[]) => Promise<number[][]>,
): void {
  chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
    const pages = pagesToCompare(message);
    if (!pages) return false;
    compare(pages).then(
      (alike) => {
        reply({ alike });
      },
      (error: unknown) => {
        reply({ error: String(error) });
      },
    );
    return true;
  });
}

function pagesToCompare(message: unknown): PageToRead[] | undefined {
  if (typeof message !== "object" || message === null) return undefined;
  if (!("pagesToCompare" in message)) return undefined;
  const pages: unknown = message.pagesToCompare;
  return Array.isArray(pages) && pages.every(isPageToRead) ? pages : undefined;
}

function isPageToRead(page: unknown): page is PageToRead {
  return (
    typeof page === "object" &&
    page !== null &&
    "title" in page &&
    typeof page.title === "string" &&
    "address" in page &&
    typeof page.address === "string"
  );
}
