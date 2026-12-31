export type OpenTab = { id: number; title: string; address: string };
export type TabNode = { tabId: number; title: string };

const browserNewTabPage = /^(?!https?:)[a-z]+:\/\/newtab\/$/;

export function buildGraph(
  tabs: readonly OpenTab[],
  graphPage: string,
): TabNode[] {
  return tabs
    .filter(
      ({ address }) =>
        address !== graphPage && !browserNewTabPage.test(address),
    )
    .map(({ id, title, address }) => ({
      tabId: id,
      title: title.trim() || address || "Untitled tab",
    }));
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
