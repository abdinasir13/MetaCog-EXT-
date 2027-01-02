import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { splitRows, sumRows, toLengthOne } from "./domain/vectors.ts";

export type SentenceModel = (
  texts: readonly string[],
) => Promise<Float32Array[]>;

export async function createSentenceModel(
  files: { model: Uint8Array; tokenizer: object; tokenizerConfig: object },
  pooling: "first" | "mean",
): Promise<SentenceModel> {
  env.wasm.numThreads = 1;
  const tokenizer = new Tokenizer(files.tokenizer, files.tokenizerConfig);
  const session = await InferenceSession.create(files.model);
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
    const rows = splitRows(numbers, output.dims[2]);
    return toLengthOne(pooling === "first" ? rows[0] : sumRows(rows));
  }

  return async (texts) => {
    const vectors: Float32Array[] = [];
    for (const text of texts) {
      const vector = known.get(text) ?? (await readText(text));
      known.set(text, vector);
      vectors.push(vector);
    }
    return vectors;
  };
}
