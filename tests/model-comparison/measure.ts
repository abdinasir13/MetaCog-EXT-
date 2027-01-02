import { stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { downloadFiles } from "../../model/download.ts";
import type { HowAlike } from "../../src/domain/grouping.ts";
import {
  pageText,
  textChoices,
  textsOf,
  type TextFrom,
} from "../../src/domain/page-text.ts";
import { addSameSite } from "../../src/domain/same-site.ts";
import { candidateNamed } from "./candidates.ts";
import { scoreSession, type Links } from "./scoring.ts";
import { sessionsIn } from "./sessions.ts";
import { average, bestTrial, scoreOnUnseenSessions } from "./settings.ts";
import {
  nothingTypical,
  typicalChoices,
  typicalOf,
  type TypicalRemoved,
} from "./typical.ts";

type Choice = {
  textFrom: TextFrom;
  typicalRemoved: TypicalRemoved;
  sameSiteBonus: number;
};
type Setting = Choice & { closeEnough: number };

const sessions = sessionsIn(new URL("../sessions/tuning/", import.meta.url));
const limits = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);

const candidate = candidateNamed(process.argv[2]);
const folder = join(import.meta.dirname, "models", candidate.name);
await downloadFiles(candidate.files, folder);
const files = await Promise.all(
  candidate.files.map(({ url }) => stat(join(folder, basename(url)))),
);

const memoryBeforeMb = memoryMb();
const compareTexts = await candidate.load(folder);
const pageTimesMs: number[] = [];
for (const page of sessions.flat()) {
  const startedAtMs = performance.now();
  await compareTexts([pageText(page, "title and address")], nothingTypical);
  pageTimesMs.push(performance.now() - startedAtMs);
}
const memoryUsedMb = memoryMb() - memoryBeforeMb;

const choices: (Choice & { comparisons: HowAlike[] })[] = [];
for (const textFrom of textChoices) {
  for (const typicalRemoved of typicalChoices) {
    const comparisons = await compareSessions(textFrom, typicalRemoved);
    for (const sameSiteBonus of [0, 0.2, 0.4]) {
      choices.push({
        textFrom,
        typicalRemoved,
        sameSiteBonus,
        comparisons: comparisons.map((howAlike, i) =>
          addSameSite(howAlike, sessions[i], sameSiteBonus),
        ),
      });
    }
  }
}

const trials = tryEverySetting("with links");
console.log(
  JSON.stringify({
    Candidate: candidate.name,
    Accuracy: scores(trials),
    "Chosen settings": describe(bestTrial(trials).setting),
    "Without links": scores(tryEverySetting("without links")),
    "Memory (MB)": memoryUsedMb.toFixed(0),
    "Typical page (ms)": middle(pageTimesMs).toFixed(1),
    "Slowest page (ms)": Math.max(...pageTimesMs).toFixed(1),
    "Files (MB)": (
      files.reduce((sum, { size }) => sum + size, 0) / 1e6
    ).toFixed(1),
  }),
);

async function compareSessions(
  textFrom: TextFrom,
  typicalRemoved: TypicalRemoved,
): Promise<HowAlike[]> {
  const comparisons: HowAlike[] = [];
  for (const pages of sessions) {
    const otherPages = sessions.filter((session) => session !== pages).flat();
    const howAlike = await compareTexts(
      textsOf(pages, textFrom),
      typicalOf(textsOf(otherPages, textFrom), typicalRemoved),
    );
    const table = pages.map((_, page) =>
      pages.map((_, otherPage) => howAlike(page, otherPage)),
    );
    comparisons.push((page, otherPage) => table[page][otherPage]);
  }
  return comparisons;
}

function tryEverySetting(links: Links) {
  return choices.flatMap(({ comparisons, ...choice }) =>
    limits.map((closeEnough) => ({
      setting: { ...choice, closeEnough },
      scores: sessions.map((pages, i) =>
        scoreSession(pages, comparisons[i], closeEnough, links),
      ),
    })),
  );
}

function scores(trials: ReturnType<typeof tryEverySetting>): string {
  const best = percent(average(bestTrial(trials).scores));
  return `${best} (${percent(scoreOnUnseenSessions(trials))} on unseen sessions)`;
}

function describe({
  textFrom,
  typicalRemoved,
  sameSiteBonus,
  closeEnough,
}: Setting): string {
  return `${textFrom}, ${typicalRemoved} removed, ${String(sameSiteBonus)} for the same site, ${String(closeEnough)}`;
}

function memoryMb(): number {
  globalThis.gc?.();
  return process.memoryUsage.rss() / 1e6;
}

function middle(numbers: readonly number[]): number {
  return numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];
}

function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
