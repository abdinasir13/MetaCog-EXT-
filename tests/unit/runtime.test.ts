import { readFile } from "node:fs/promises";
import * as official from "onnxruntime-web/wasm";
import { expect, test } from "vitest";
import { gteSmallFolder } from "../../model/gte-small.ts";
import * as small from "../../model/runtime/runtime.mjs";
import { createSentenceModel, type Runtime } from "../../src/sentence-model.ts";
import { readObject } from "../model-comparison/tokenizer.ts";

const texts = [
  "How bees make honey https://garden.example/bees",
  "",
  "night trains ".repeat(400),
  "Night trains to Vienna https://rail.example/night",
  "夜行列車 Wien",
];

test("the extension's small runtime gives the same numbers as the official one", async () => {
  const readWithSmall = await modelWith(
    small,
    "../../model/runtime/gte-small.ort",
  );
  const readWithOfficial = await modelWith(
    official,
    "../../model/gte-small/model_quantized.onnx",
  );

  const expected = await readWithOfficial(texts);
  const actual = await readWithSmall(texts);

  for (const [i, numbers] of expected.entries()) {
    const differences = numbers.map((number, j) =>
      Math.abs(number - actual[i][j]),
    );
    expect(Math.max(...differences)).toBeLessThan(0.0001);
  }
});

async function modelWith(runtime: Runtime, path: string) {
  return createSentenceModel(
    runtime,
    {
      model: await readFile(new URL(path, import.meta.url)),
      tokenizer: await readObject(`${gteSmallFolder}/tokenizer.json`),
      tokenizerConfig: await readObject(
        `${gteSmallFolder}/tokenizer_config.json`,
      ),
    },
    "mean",
  );
}
