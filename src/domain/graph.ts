export type OpenTab = { id: number; title: string; address: string };
export type TabNode = { tabId: number; title: string };

const browserNewTabPage = /^(?!https?:)[a-z]+:\/\/newtab\/$/;

export function buildGraph(
  tabs: readonly OpenTab[],
  graphPage: string,
): TabNode[] {
  return tabsOnGraph(tabs, graphPage).map(({ id, title, address }) => ({
    tabId: id,
    title: title.trim() || address || "Untitled tab",
  }));
}

export function tabsOnGraph(
  tabs: readonly OpenTab[],
  graphPage: string,
): OpenTab[] {
  return tabs.filter(
    ({ address }) => address !== graphPage && !browserNewTabPage.test(address),
  );
}

type BrowserTab = {
  id?: number;
  title?: string;
  url?: string;
  pendingUrl?: string;
};

export function toOpenTabs(tabs: readonly BrowserTab[]): OpenTab[] {
  return tabs.flatMap(({ id, title, url, pendingUrl }) =>
    id === undefined
      ? []
      : [{ id, title: title ?? "", address: url || (pendingUrl ?? "") }],
  );
}
