import type { SessionPage } from "../../src/domain/session.ts";
import { candidateNamed } from "./candidates.ts";
import { chosen } from "./chosen.ts";
import { download } from "./download.ts";
import { pageText } from "./page-text.ts";
import { scoreSession, type Links } from "./scoring.ts";
import { sessionsIn } from "./sessions.ts";
import { average } from "./settings.ts";

const { rule, textFrom, typicalRemoved, closeEnough } = chosen;
const candidate = candidateNamed(chosen.candidate);
const compareTexts = await candidate.load(await download(candidate));
const tuning = sessionsIn(new URL("../sessions/tuning/", import.meta.url));
const heldOut = sessionsIn(new URL("../held-out-sessions/", import.meta.url));
const typicalTexts = typicalRemoved ? textsOf(tuning.flat()) : [];

for (const links of ["with links", "without links"] satisfies Links[]) {
  const scores: number[] = [];
  for (const pages of heldOut) {
    const howAlike = await compareTexts(textsOf(pages), typicalTexts);
    scores.push(scoreSession(pages, howAlike, closeEnough, { rule, links }));
  }
  console.log(`Held-out sessions, ${links}:`, average(scores), scores);
}

function textsOf(pages: readonly SessionPage[]): string[] {
  return pages.map((page) => pageText(page, textFrom));
}
