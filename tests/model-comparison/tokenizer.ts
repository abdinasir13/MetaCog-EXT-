import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Tokenizer } from "@huggingface/tokenizers";

export async function readTokenizer(folder: string): Promise<Tokenizer> {
  return new Tokenizer(
    await readObject(join(folder, "tokenizer.json")),
    await readObject(join(folder, "tokenizer_config.json")),
  );
}

export async function readObject(path: string): Promise<object> {
  const value: unknown = JSON.parse(await readFile(path, "utf8"));
  if (typeof value !== "object" || value === null) {
    throw new Error(`${path} must hold a JSON object`);
  }
  return value;
}
