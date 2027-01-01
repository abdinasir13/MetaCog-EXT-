import { stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { candidateNamed, type HowAlike } from "./candidates.ts";
import { download } from "./download.ts";
import { pageText, textChoices, type TextFrom } from "./page-text.ts";
import { scoreSession, type Links, type Rule } from "./scoring.ts";
import { sessionsIn } from "./sessions.ts";
import { average, bestTrial, scoreOnUnseenSessions } from "./settings.ts";

type Choice = { textFrom: TextFrom; typicalRemoved: boolean };
type Setting = Choice & { closeEnough: number };

const sessions = sessionsIn(new URL("../sessions/tuning/", import.meta.url));
const limits = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);

const candidate = candidateNamed(process.argv[2]);
const folder = await download(candidate);
const files = await Promise.all(
  candidate.files.map(({ url }) => stat(join(folder, basename(url)))),
);

const memoryBeforeMb = memoryMb();
const compareTexts = await candidate.load(folder);
const pageTimesMs: number[] = [];
for (const page of sessions.flat()) {
  const startedAtMs = performance.now();
  await compareTexts([pageText(page, "title and address")], []);
  pageTimesMs.push(performance.now() - startedAtMs);
}
const memoryUsedMb = memoryMb() - memoryBeforeMb;

const choices: (Choice & { comparisons: HowAlike[] })[] = [];
for (const textFrom of textChoices) {
  for (const typicalRemoved of [false, true]) {
    choices.push({
      textFrom,
      typicalRemoved,
      comparisons: await compareSessions(textFrom, typicalRemoved),
    });
  }
}

const currentRule = tryEverySetting("current rule", "with links");
const joining = tryEverySetting("joining similar tasks", "with links");
console.log(
  JSON.stringify({
    Candidate: candidate.name,
    "Current rule": scores(currentRule),
    "Chosen settings": describe(bestTrial(currentRule).setting),
    "Joining similar tasks": scores(joining),
    "Chosen settings when joining": describe(bestTrial(joining).setting),
    "Without links": scores(tryEverySetting("current rule", "without links")),
    "Joining, without links": scores(
      tryEverySetting("joining similar tasks", "without links"),
    ),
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
  typicalRemoved: boolean,
): Promise<HowAlike[]> {
  const textsOf = (pages: (typeof sessions)[number]) =>
    pages.map((page) => pageText(page, textFrom));
  const typicalTexts = typicalRemoved ? textsOf(sessions.flat()) : [];
  const comparisons: HowAlike[] = [];
  for (const pages of sessions) {
    const howAlike = await compareTexts(textsOf(pages), typicalTexts);
    const table = pages.map((_, page) =>
      pages.map((_, otherPage) => howAlike(page, otherPage)),
    );
    comparisons.push((page, otherPage) => table[page][otherPage]);
  }
  return comparisons;
}

function tryEverySetting(rule: Rule, links: Links) {
  return choices.flatMap(({ textFrom, typicalRemoved, comparisons }) =>
    limits.map((closeEnough) => ({
      setting: { textFrom, typicalRemoved, closeEnough },
      scores: sessions.map((pages, i) =>
        scoreSession(pages, comparisons[i], closeEnough, { rule, links }),
      ),
    })),
  );
}

function scores(trials: ReturnType<typeof tryEverySetting>): string {
  const best = percent(average(bestTrial(trials).scores));
  return `${best} (${percent(scoreOnUnseenSessions(trials))} on unseen sessions)`;
}

function describe({ textFrom, typicalRemoved, closeEnough }: Setting): string {
  const typical = typicalRemoved ? ", typical page removed" : "";
  return `${textFrom}${typical}, ${String(closeEnough)}`;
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
