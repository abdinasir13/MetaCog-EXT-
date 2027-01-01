import { candidateNamed } from "./candidates.ts";
import { chosen } from "./chosen.ts";
import { download } from "./download.ts";
import { textsOf } from "./page-text.ts";
import { addSameSite } from "./same-site.ts";
import { scoreSession, type Links } from "./scoring.ts";
import { sessionsIn } from "./sessions.ts";
import { average } from "./settings.ts";
import { typicalOf } from "./typical.ts";

const { textFrom, typicalRemoved, sameSiteBonus, closeEnough } = chosen;
const candidate = candidateNamed(chosen.candidate);
const compareTexts = await candidate.load(await download(candidate));
const tuning = sessionsIn(new URL("../sessions/tuning/", import.meta.url));
const heldOut = sessionsIn(new URL("../held-out-sessions/", import.meta.url));
const typical = typicalOf(textsOf(tuning.flat(), textFrom), typicalRemoved);

for (const links of ["with links", "without links"] satisfies Links[]) {
  const scores: number[] = [];
  for (const pages of heldOut) {
    const howAlike = addSameSite(
      await compareTexts(textsOf(pages, textFrom), typical),
      pages,
      sameSiteBonus,
    );
    scores.push(scoreSession(pages, howAlike, closeEnough, links));
  }
  console.log(`Held-out sessions, ${links}:`, average(scores), scores);
}
