import { readFile } from "node:fs/promises";
import { downloadFiles } from "../../model/download.ts";
import { gteSmallFolder } from "../../model/gte-small.ts";
import { textsOf } from "../../src/domain/page-text.ts";
import { addSameSite } from "../../src/domain/same-site.ts";
import type { HowAlike } from "../../src/domain/grouping.ts";
import type { SessionPage } from "../../src/domain/session.ts";
import { createOnDeviceModel } from "../../src/on-device-model.ts";
import { candidateNamed } from "./candidates.ts";
import { chosen } from "./chosen.ts";
import { scoreSession } from "./scoring.ts";
import { sessionsIn } from "./sessions.ts";
import { average } from "./settings.ts";
import { typicalOf } from "./typical.ts";

const lowestAccuracy = 0.65;
const onDeviceModel = createOnDeviceModel(readFile);

const { textFrom, typicalRemoved, sameSiteBonus, closeEnough } = chosen;
const { files, load } = candidateNamed(chosen.candidate);
await downloadFiles(files, gteSmallFolder);
const compareTexts = await load(gteSmallFolder);
const tuning = sessionsIn(new URL("../sessions/tuning/", import.meta.url));
const heldOut = sessionsIn(new URL("../held-out-sessions/", import.meta.url));

for (const [name, sessions] of [
  ["Tuning", tuning],
  ["Held-out", heldOut],
] as const) {
  const scores: number[] = [];
  for (const pages of sessions) {
    const otherPages = tuning.filter((session) => session !== pages).flat();
    const howAlike = addSameSite(
      await compareTexts(
        textsOf(pages, textFrom),
        typicalOf(textsOf(otherPages, textFrom), typicalRemoved),
      ),
      pages,
      sameSiteBonus,
    );
    if (sessions === heldOut) await checkExtension(pages, howAlike);
    scores.push(scoreSession(pages, howAlike, closeEnough, "with links"));
  }
  const accuracy = average(scores);
  console.log(`${name} sessions: ${percent(accuracy)}`, scores.map(percent));
  if (!(accuracy >= lowestAccuracy)) {
    console.error(
      `Accuracy on the ${name.toLowerCase()} sessions is below ${percent(lowestAccuracy)}. Find what made grouping worse`,
    );
    process.exitCode = 1;
  }
}

async function checkExtension(
  pages: readonly SessionPage[],
  expected: HowAlike,
): Promise<void> {
  const found = await onDeviceModel.comparePages(pages);
  const isSame = pages.every((_, page) =>
    pages.every(
      (_, otherPage) =>
        Math.abs(found(page, otherPage) - expected(page, otherPage)) < 0.0001,
    ),
  );
  if (!isSame) {
    console.error(
      "The extension compares pages differently from this check. If a tuning session changed, run `pnpm run save-typical-pages`",
    );
    process.exitCode = 1;
  }
}

function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
