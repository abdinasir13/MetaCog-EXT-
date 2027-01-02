import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  findTypical,
  howAlikeVectors,
  sumRows,
  toLengthOne,
} from "../../src/domain/vectors.ts";
import type { CompareTexts } from "./candidates.ts";
import { readTokenizer } from "./tokenizer.ts";

const numbersPerToken = 256;

export async function loadStaticModel(folder: string): Promise<CompareTexts> {
  const tokenizer = await readTokenizer(folder);
  const unknown = tokenizer.token_to_id("[UNK]");
  const file = await readFile(join(folder, "model.safetensors"));
  const start = 8 + Number(file.readBigUInt64LE(0));
  const numbers = new Float32Array(new Uint8Array(file.subarray(start)).buffer);
  const noWords = new Float32Array(numbersPerToken);

  function vectorOf(text: string): Float32Array {
    const { ids } = tokenizer.encode(text, { add_special_tokens: false });
    const rows = ids
      .filter((id) => id !== unknown)
      .map((id) =>
        numbers.subarray(id * numbersPerToken, (id + 1) * numbersPerToken),
      );
    return toLengthOne(sumRows([noWords, ...rows]));
  }

  return (texts, typical) =>
    Promise.resolve(
      howAlikeVectors(
        texts.map(vectorOf),
        findTypical(typical.texts.map(vectorOf), typical.directionsRemoved),
      ),
    );
}
