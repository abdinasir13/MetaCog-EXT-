import { accuracy } from "../../src/domain/accuracy.ts";
import {
  groupTabs,
  taskForTab,
  type TabToGroup,
  type Task,
} from "../../src/domain/grouping.ts";
import type { SessionPage } from "../../src/domain/session.ts";
import type { HowAlike } from "./candidates.ts";

export type Rule = "current rule" | "joining similar tasks";
export type Links = "with links" | "without links";

export function scoreSession(
  pages: readonly SessionPage[],
  howAlike: HowAlike,
  closeEnough: number,
  { rule, links }: { rule: Rule; links: Links },
): number {
  const tabs = pages.map((page, id) =>
    links === "with links" && page.opened === "link"
      ? { id, linkedFromTabId: page.fromPage - 1 }
      : { id },
  );
  const group = rule === "current rule" ? groupTabs : groupJoiningTasks;
  const tasks = group(tabs, howAlike, closeEnough);
  return accuracy(
    pages.map(({ realTask }, id) => ({
      realTask,
      task: String(tasks.findIndex(({ tabIds }) => tabIds.includes(id))),
    })),
  );
}

function groupJoiningTasks(
  tabs: readonly TabToGroup[],
  howAlike: HowAlike,
  closeEnough: number,
): Task[] {
  return tabs.reduce<Task[]>((tasks, tab) => {
    const joined = taskForTab(tab, tasks, howAlike, closeEnough);
    const changed = { tabIds: [...(joined?.tabIds ?? []), tab.id] };
    const others = tasks.filter((task) => task !== joined);
    const similar = mostSimilarTask(changed, others, howAlike, closeEnough);
    return [
      ...others.filter((task) => task !== similar),
      { tabIds: [...(similar?.tabIds ?? []), ...changed.tabIds] },
    ];
  }, []);
}

function mostSimilarTask(
  { tabIds }: Task,
  tasks: readonly Task[],
  howAlike: HowAlike,
  closeEnough: number,
): Task | undefined {
  let best: { task: Task; alike: number } | undefined;
  for (const task of tasks) {
    const pairs = tabIds.flatMap((id) =>
      task.tabIds.map((otherId) => howAlike(id, otherId)),
    );
    const alike = pairs.reduce((sum, pair) => sum + pair, 0) / pairs.length;
    if (alike >= closeEnough && (!best || alike > best.alike)) {
      best = { task, alike };
    }
  }
  return best?.task;
}
