import type { OpenTab } from "./graph.ts";
import type { HowAlike, Task } from "./grouping.ts";
import { searchText } from "./search.ts";

export function nameTask(
  { tabIds }: Task,
  tabs: readonly OpenTab[],
  howAlike: HowAlike,
): string {
  const taskTabs = tabIds.flatMap(
    (tabId) => tabs.find(({ id }) => id === tabId) ?? [],
  );
  const mostTypical = (textOf: TextOf) =>
    mostTypicalText(taskTabs, textOf, howAlike);
  return (
    mostTypical(({ address }) => searchText(address)) ??
    mostTypical(({ title }) => title.trim()) ??
    mostTypical(({ address }) => address) ??
    "Untitled task"
  );
}

type TextOf = (tab: OpenTab) => string | undefined;

function mostTypicalText(
  tabs: readonly OpenTab[],
  textOf: TextOf,
  howAlike: HowAlike,
): string | undefined {
  let best: { text: string; alike: number } | undefined;
  for (const tab of tabs) {
    const text = textOf(tab);
    if (!text) continue;
    const alike = totalAlike(tab, tabs, howAlike);
    if (!best || alike > best.alike) best = { text, alike };
  }
  return best?.text;
}

function totalAlike(
  tab: OpenTab,
  tabs: readonly OpenTab[],
  howAlike: HowAlike,
): number {
  return tabs
    .filter((other) => other !== tab)
    .reduce((total, other) => total + howAlike(tab.id, other.id), 0);
}
