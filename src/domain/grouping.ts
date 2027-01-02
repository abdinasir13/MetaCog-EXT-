export type Task = { tabIds: readonly number[] };
export type TabToGroup = {
  id: number;
  isSearch: boolean;
  linkedFromTabId?: number;
};
export type HowAlike = (tabId: number, otherTabId: number) => number;
export type MayJoin = (task: Task, otherTask: Task) => boolean;

export function groupTabs(
  tabs: readonly TabToGroup[],
  howAlike: HowAlike,
  closeEnough: number,
): Task[] {
  return tabs.reduce<Task[]>(
    (tasks, tab, index) =>
      addTab(tab, tabs[index - 1], tasks, howAlike, closeEnough),
    [],
  );
}

export function addTab(
  tab: TabToGroup,
  previousTab: TabToGroup | undefined,
  tasks: readonly Task[],
  howAlike: HowAlike,
  closeEnough: number,
  mayJoin: MayJoin = () => true,
): Task[] {
  const task = taskForTab(tab, tasks, howAlike, closeEnough);
  const changed = { tabIds: [...(task?.tabIds ?? []), tab.id] };
  const grouped = task
    ? tasks.with(tasks.indexOf(task), changed)
    : [...tasks, changed];
  const unmatched = taskOfUnmatchedTab(previousTab, grouped);
  const { joined, remaining } =
    unmatched && mayJoin(changed, unmatched)
      ? joinTasks(changed, unmatched, grouped)
      : { joined: changed, remaining: grouped };
  return joinSimilarTasks(joined, remaining, howAlike, closeEnough, mayJoin);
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

function taskOfUnmatchedTab(
  previousTab: TabToGroup | undefined,
  tasks: readonly Task[],
): Task | undefined {
  if (!previousTab || previousTab.isSearch) return undefined;
  return tasks.find(
    ({ tabIds }) => tabIds.length === 1 && tabIds[0] === previousTab.id,
  );
}

function joinSimilarTasks(
  changed: Task,
  tasks: readonly Task[],
  howAlike: HowAlike,
  closeEnough: number,
  mayJoin: MayJoin,
): Task[] {
  const others = tasks.filter(
    (task) => task !== changed && mayJoin(changed, task),
  );
  const similar = mostSimilarTask(
    changed.tabIds,
    others,
    howAlike,
    closeEnough,
  );
  if (!similar) return [...tasks];
  const { joined, remaining } = joinTasks(changed, similar, tasks);
  return joinSimilarTasks(joined, remaining, howAlike, closeEnough, mayJoin);
}

function joinTasks(
  task: Task,
  otherTask: Task,
  tasks: readonly Task[],
): { joined: Task; remaining: Task[] } {
  const [older, newer] = tasks.filter(
    (candidate) => candidate === task || candidate === otherTask,
  );
  const joined = { tabIds: [...older.tabIds, ...newer.tabIds] };
  const remaining = tasks
    .with(tasks.indexOf(older), joined)
    .filter((candidate) => candidate !== newer);
  return { joined, remaining };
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
