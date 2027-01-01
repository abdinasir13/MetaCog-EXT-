export type Trial<Setting> = { setting: Setting; scores: readonly number[] };

export function bestTrial<Setting>(
  trials: readonly Trial<Setting>[],
): Trial<Setting> {
  return trials.reduce((best, trial) =>
    average(trial.scores) > average(best.scores) ? trial : best,
  );
}

export function scoreOnUnseenSessions<Setting>(
  trials: readonly Trial<Setting>[],
): number {
  return average(
    trials[0].scores.map((_, unseen) => {
      const chosen = bestTrial(
        trials.map(({ setting, scores }) => ({
          setting: { setting, unseenScore: scores[unseen] },
          scores: scores.toSpliced(unseen, 1),
        })),
      );
      return chosen.setting.unseenScore;
    }),
  );
}

export function average(numbers: readonly number[]): number {
  return numbers.reduce((sum, number) => sum + number, 0) / numbers.length;
}
