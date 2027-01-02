import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as runtime from "onnxruntime-web/wasm";
import { findTypical, howAlikeVectors } from "../../src/domain/vectors.ts";
import {
  createSentenceModel,
  type SentenceModel,
} from "../../src/sentence-model.ts";
import type { CompareTexts } from "./candidates.ts";
import { readObject } from "./tokenizer.ts";

export async function loadSentenceModel(
  folder: string,
  pooling: "first" | "mean",
): Promise<CompareTexts> {
  const readTexts = await readSentenceModel(folder, pooling);
  return async (texts, typical) =>
    howAlikeVectors(
      await readTexts(texts),
      findTypical(await readTexts(typical.texts), typical.directionsRemoved),
    );
}

export async function readSentenceModel(
  folder: string,
  pooling: "first" | "mean",
): Promise<SentenceModel> {
  return createSentenceModel(
    runtime,
    {
      model: await readFile(join(folder, "model_quantized.onnx")),
      tokenizer: await readObject(join(folder, "tokenizer.json")),
      tokenizerConfig: await readObject(join(folder, "tokenizer_config.json")),
    },
    pooling,
  );
}
