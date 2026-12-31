import { toOpenTabs, type OpenTab } from "./domain/graph.ts";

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

export async function selectTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.update(tabId, { active: true });
  if (tab) await chrome.windows.update(tab.windowId, { focused: true });
}
