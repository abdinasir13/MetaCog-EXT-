import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { textsOf } from "../src/domain/page-text.ts";
import { findTypical } from "../src/domain/vectors.ts";
import { textFrom } from "../src/on-device-model.ts";
import { chosen } from "../tests/model-comparison/chosen.ts";
import { readSentenceModel } from "../tests/model-comparison/sentence-model.ts";
import { sessionsIn } from "../tests/model-comparison/sessions.ts";
import { typicalOf } from "../tests/model-comparison/typical.ts";
import { gteSmallFolder } from "./gte-small.ts";

const sessions = sessionsIn(
  new URL("../tests/sessions/tuning/", import.meta.url),
);
const { texts, directionsRemoved } = typicalOf(
  textsOf(sessions.flat(), textFrom),
  chosen.typicalRemoved,
);
const readTexts = await readSentenceModel(gteSmallFolder, "mean");
const { average, directions } = findTypical(
  await readTexts(texts),
  directionsRemoved,
);
await writeFile(
  join(import.meta.dirname, "typical-pages.bin"),
  [average, ...directions].map((row) => new Uint8Array(row.buffer)),
);
