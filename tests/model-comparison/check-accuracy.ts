import { downloadFiles } from "../../model/download.ts";
import { gteSmallFolder } from "../../model/gte-small.ts";
import { candidateNamed } from "./candidates.ts";
import { chosen } from "./chosen.ts";
import { textsOf } from "./page-text.ts";
import { addSameSite } from "./same-site.ts";
import { scoreSession } from "./scoring.ts";
import { sessionsIn } from "./sessions.ts";
import { average } from "./settings.ts";
import { typicalOf } from "./typical.ts";

const lowestAccuracy = 0.65;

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

function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
