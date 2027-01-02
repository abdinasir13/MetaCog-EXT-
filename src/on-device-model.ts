import * as runtime from "../model/runtime/runtime.mjs";
import type { HowAlike } from "./domain/grouping.ts";
import { textsOf, type PageToRead, type TextFrom } from "./domain/page-text.ts";
import { addSameSite } from "./domain/same-site.ts";
import { howAlikeVectors, splitRows, type Typical } from "./domain/vectors.ts";
import { createSentenceModel, type SentenceModel } from "./sentence-model.ts";

const numbersPerText = 384;
const textsReadPerSave = 10;
const files = {
  model: new URL("../model/runtime/gte-small.ort", import.meta.url),
  tokenizer: new URL("../model/gte-small/tokenizer.json", import.meta.url),
  tokenizerConfig: new URL(
    "../model/gte-small/tokenizer_config.json",
    import.meta.url,
  ),
  typicalPages: new URL("../model/typical-pages.bin", import.meta.url),
};

export const textFrom: TextFrom = "title and address";
export const sameSiteBonus = 0.4;
export const closeEnough = 0.12;

export type ReadFile = (address: URL) => Promise<Uint8Array>;

export type SavedVectors = {
  load: () => Promise<Map<string, Float32Array>>;
  add: (vectors: ReadonlyMap<string, Float32Array>) => Promise<void>;
  remove: (texts: readonly string[]) => Promise<void>;
};

export function createOnDeviceModel(
  readFile: ReadFile,
  savedVectors: SavedVectors = {
    load: () => Promise.resolve(new Map()),
    add: () => Promise.resolve(),
    remove: () => Promise.resolve(),
  },
) {
  let loading: ReturnType<typeof load> | undefined;

  async function comparePages(pages: readonly PageToRead[]): Promise<HowAlike> {
    loading ??= load(readFile, savedVectors);
    const { readTexts, known, typical } = await loading.catch(
      (error: unknown) => {
        loading = undefined;
        throw error;
      },
    );
    const texts = textsOf(pages, textFrom);
    const gone = [...known.keys()].filter((text) => !texts.includes(text));
    for (const text of gone) known.delete(text);
    if (gone.length > 0) void savedVectors.remove(gone);
    const unread = texts.filter((text) => !known.has(text));
    for (let i = 0; i < unread.length; i += textsReadPerSave) {
      const batch = unread.slice(i, i + textsReadPerSave);
      const vectors = await readTexts(batch);
      void savedVectors.add(
        new Map(batch.map((text, i) => [text, vectors[i]])),
      );
    }
    const vectors = await readTexts(texts);
    return addSameSite(howAlikeVectors(vectors, typical), pages, sameSiteBonus);
  }

  return { comparePages };
}

async function load(
  readFile: ReadFile,
  savedVectors: SavedVectors,
): Promise<{
  readTexts: SentenceModel;
  known: Map<string, Float32Array>;
  typical: Typical;
}> {
  const [known, model, tokenizer, tokenizerConfig, typicalPages] =
    await Promise.all([
      savedVectors.load(),
      readFile(files.model),
      readFile(files.tokenizer),
      readFile(files.tokenizerConfig),
      readFile(files.typicalPages),
    ]);
  const [average, ...directions] = splitRows(
    new Float32Array(typicalPages.slice().buffer),
    numbersPerText,
  );
  const readTexts = await createSentenceModel(
    runtime,
    {
      model,
      tokenizer: parseObject(tokenizer),
      tokenizerConfig: parseObject(tokenizerConfig),
    },
    "mean",
    known,
  );
  freeMemory(model);
  return {
    readTexts,
    known,
    typical: { average, directions },
  };
}

function freeMemory({ buffer }: Uint8Array): void {
  if (buffer instanceof ArrayBuffer) buffer.transfer(0);
}

function parseObject(bytes: Uint8Array): object {
  const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof value !== "object" || value === null) {
    throw new Error("The tokenizer files must hold JSON objects");
  }
  return value;
}
