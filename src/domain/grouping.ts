export type Task = { tabIds: readonly number[] };
export type TabToGroup = { id: number; linkedFromTabId?: number };
type HowAlike = (tabId: number, otherTabId: number) => number;

export function groupTabs(
  tabs: readonly TabToGroup[],
  howAlike: HowAlike,
  closeEnough: number,
): Task[] {
  return tabs.reduce<Task[]>((tasks, tab) => {
    const task = taskForTab(tab, tasks, howAlike, closeEnough);
    const changed = { tabIds: [...(task?.tabIds ?? []), tab.id] };
    const grouped = task
      ? tasks.with(tasks.indexOf(task), changed)
      : [...tasks, changed];
    return joinSimilarTasks(changed, grouped, howAlike, closeEnough);
  }, []);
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
    ) ?? mostSimilarTask([id], tasks, howAlike, closeEnough)
  );
}

function joinSimilarTasks(
  changed: Task,
  tasks: readonly Task[],
  howAlike: HowAlike,
  closeEnough: number,
): Task[] {
  const others = tasks.filter((task) => task !== changed);
  const similar = mostSimilarTask(
    changed.tabIds,
    others,
    howAlike,
    closeEnough,
  );
  if (!similar) return [...tasks];
  const [older, newer] = tasks.filter(
    (task) => task === changed || task === similar,
  );
  const joined = { tabIds: [...older.tabIds, ...newer.tabIds] };
  const remaining = tasks
    .with(tasks.indexOf(older), joined)
    .filter((task) => task !== newer);
  return joinSimilarTasks(joined, remaining, howAlike, closeEnough);
}

function mostSimilarTask<T extends Task>(
  tabIds: readonly number[],
  tasks: readonly T[],
  howAlike: HowAlike,
  closeEnough: number,
): T | undefined {
  let best: { task: T; alike: number } | undefined;
  for (const task of tasks) {
    const alike = averageAlike(tabIds, task, howAlike);
    if (alike >= closeEnough && (!best || alike > best.alike)) {
      best = { task, alike };
    }
  }
  return best?.task;
}

function averageAlike(
  tabIds: readonly number[],
  task: Task,
  howAlike: HowAlike,
): number {
  const pairs = tabIds.flatMap((tabId) =>
    task.tabIds.map((otherId) => howAlike(tabId, otherId)),
  );
  return pairs.reduce((sum, alike) => sum + alike, 0) / pairs.length;
}
