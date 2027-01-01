import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { env, InferenceSession, Tensor } from "onnxruntime-web";
import type { CompareTexts } from "./candidates.ts";
import { readTokenizer } from "./tokenizer.ts";
import { howAlikeVectors, sumRows, toLengthOne } from "./vectors.ts";

export async function loadSentenceModel(
  folder: string,
  pooling: "first" | "mean",
): Promise<CompareTexts> {
  env.wasm.numThreads = 1;
  const tokenizer = await readTokenizer(folder);
  const session = await InferenceSession.create(
    await readFile(join(folder, "model_quantized.onnx")),
  );
  const known = new Map<string, Float32Array>();

  async function readText(text: string): Promise<Float32Array> {
    const { ids } = tokenizer.encode(text, {
      truncation: true,
      max_length: 512,
    });
    const shape = [1, ids.length];
    const everyToken = (value: bigint) =>
      new Tensor("int64", new BigInt64Array(ids.length).fill(value), shape);
    const { last_hidden_state: output } = await session.run({
      input_ids: new Tensor("int64", BigInt64Array.from(ids, BigInt), shape),
      attention_mask: everyToken(1n),
      token_type_ids: everyToken(0n),
    });
    const numbers = output.data;
    if (!(numbers instanceof Float32Array)) {
      throw new Error("The model must give 32-bit numbers");
    }
    const width = output.dims[2];
    const rows = ids.map((_, i) => numbers.slice(i * width, (i + 1) * width));
    return toLengthOne(pooling === "first" ? rows[0] : sumRows(rows));
  }

  async function vectorsOf(texts: readonly string[]) {
    const vectors: Float32Array[] = [];
    for (const text of texts) {
      const vector = known.get(text) ?? (await readText(text));
      known.set(text, vector);
      vectors.push(vector);
    }
    return vectors;
  }

  return async (texts, typical) =>
    howAlikeVectors(await vectorsOf(texts), {
      ...typical,
      pages: await vectorsOf(typical.pages),
    });
}
