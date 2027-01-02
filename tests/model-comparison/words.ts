import type { HowAlike } from "../../src/domain/grouping.ts";

export function compareWords(texts: readonly string[]): Promise<HowAlike> {
  const pages = texts.map(
    (text) => new Set(text.toLowerCase().match(/[a-z0-9]+/g)),
  );
  return Promise.resolve((page, otherPage) => {
    const words = pages[page];
    const otherWords = pages[otherPage];
    const shared = [...words].filter((word) => otherWords.has(word)).length;
    return shared && shared / Math.sqrt(words.size * otherWords.size);
  });
}
