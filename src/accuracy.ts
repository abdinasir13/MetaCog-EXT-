export type ScoredPage = { realTask: string; task: string };

export function accuracy(pages: readonly ScoredPage[]): number {
  if (pages.length === 0) throw new Error("There are no pages to score");
  const overlaps = countOverlaps(pages);
  const correctPages = matchTasks(overlaps).reduce(
    (total, realTask, task) => total + overlaps[realTask][task],
    0,
  );
  return correctPages / pages.length;
}

function countOverlaps(pages: readonly ScoredPage[]): number[][] {
  const realTasks = [...new Set(pages.map(({ realTask }) => realTask))];
  const tasks = [...new Set(pages.map(({ task }) => task))];
  const size = Math.max(realTasks.length, tasks.length);
  const overlaps = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 0),
  );
  for (const { realTask, task } of pages) {
    overlaps[realTasks.indexOf(realTask)][tasks.indexOf(task)] += 1;
  }
  return overlaps;
}

function matchTasks(overlaps: readonly (readonly number[])[]): number[] {
  const prices = overlaps.map(() => 0);
  const winners: number[] = [];
  const bidders = [...overlaps.keys()];

  for (const bidder of bidders) {
    const task = bestTask(overlaps[bidder], prices);
    if (task in winners) bidders.push(winners[task]);
    winners[task] = bidder;
    prices[task] += 1;
  }
  return winners;
}

function bestTask(
  overlaps: readonly number[],
  prices: readonly number[],
): number {
  const pageValue = prices.length + 1;
  const gains = overlaps.map(
    (overlap, task) => overlap * pageValue - prices[task],
  );
  return gains.indexOf(Math.max(...gains));
}
