import type { HowAlike } from "./domain/grouping.ts";
import { textsOf, type PageToRead, type TextFrom } from "./domain/page-text.ts";
import { addSameSite } from "./domain/same-site.ts";
import { howAlikeVectors, splitRows, type Typical } from "./domain/vectors.ts";
import { createSentenceModel, type SentenceModel } from "./sentence-model.ts";

const numbersPerText = 384;
const files = {
  model: new URL("../model/gte-small/model_quantized.onnx", import.meta.url),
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

export function createOnDeviceModel(readFile: ReadFile) {
  let loading: ReturnType<typeof load> | undefined;

  async function comparePages(pages: readonly PageToRead[]): Promise<HowAlike> {
    loading ??= load(readFile);
    const { readTexts, typical } = await loading.catch((error: unknown) => {
      loading = undefined;
      throw error;
    });
    const vectors = await readTexts(textsOf(pages, textFrom));
    return addSameSite(howAlikeVectors(vectors, typical), pages, sameSiteBonus);
  }

  return { comparePages };
}

async function load(
  readFile: ReadFile,
): Promise<{ readTexts: SentenceModel; typical: Typical }> {
  const [model, tokenizer, tokenizerConfig, typicalPages] = await Promise.all([
    readFile(files.model),
    readFile(files.tokenizer),
    readFile(files.tokenizerConfig),
    readFile(files.typicalPages),
  ]);
  const [average, ...directions] = splitRows(
    new Float32Array(typicalPages.slice().buffer),
    numbersPerText,
  );
  return {
    readTexts: await createSentenceModel(
      {
        model,
        tokenizer: parseObject(tokenizer),
        tokenizerConfig: parseObject(tokenizerConfig),
      },
      "mean",
    ),
    typical: { average, directions },
  };
}

function parseObject(bytes: Uint8Array): object {
  const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof value !== "object" || value === null) {
    throw new Error("The tokenizer files must hold JSON objects");
  }
  return value;
}
