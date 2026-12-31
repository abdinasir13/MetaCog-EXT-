export type Task = { tabIds: readonly number[] };
export type TabToGroup = { id: number; linkedFromTabId?: number };
type HowAlike = (tabId: number, otherTabId: number) => number;

export function groupTabs(
  tabs: readonly TabToGroup[],
  howAlike: HowAlike,
  closeEnough: number,
): Task[] {
  const tasks: { tabIds: number[] }[] = [];
  for (const tab of tabs) {
    const task = taskForTab(tab, tasks, howAlike, closeEnough);
    if (task) task.tabIds.push(tab.id);
    else tasks.push({ tabIds: [tab.id] });
  }
  return tasks;
}

export function taskForTab<T extends Task>(
  { id, linkedFromTabId }: TabToGroup,
  tasks: readonly T[],
  howAlike: HowAlike,
  closeEnough: number,
): T | undefined {
  return (
    tasks.find(({ tabIds }) =>
      tabIds.some((tabId) => tabId === linkedFromTabId),
    ) ?? mostSimilarTask(id, tasks, howAlike, closeEnough)
  );
}

function mostSimilarTask<T extends Task>(
  tabId: number,
  tasks: readonly T[],
  howAlike: HowAlike,
  closeEnough: number,
): T | undefined {
  let best: { task: T; alike: number } | undefined;
  for (const task of tasks) {
    const alike = averageAlike(tabId, task, howAlike);
    if (alike >= closeEnough && (!best || alike > best.alike)) {
      best = { task, alike };
    }
  }
  return best?.task;
}

function averageAlike(
  tabId: number,
  { tabIds }: Task,
  howAlike: HowAlike,
): number {
  const total = tabIds.reduce((sum, other) => sum + howAlike(tabId, other), 0);
  return total / tabIds.length;
}
