import { toOpenTabs, type OpenTab } from "./domain/graph.ts";
import type { GoneTab } from "./domain/saved-tasks.ts";

export const graphPage = chrome.runtime.getURL("newtab.html");

export async function listOpenTabs(): Promise<OpenTab[]> {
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

export function onExtensionStarted(listener: () => void): void {
  chrome.runtime.onStartup.addListener(listener);
  chrome.runtime.onInstalled.addListener(listener);
}

export async function selectTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.update(tabId, { active: true });
  if (tab) await chrome.windows.update(tab.windowId, { focused: true });
}
