import { loadSentenceModel } from "./sentence-model.ts";
import { loadStaticModel } from "./static-model.ts";
import { compareWords } from "./words.ts";

export type HowAlike = (page: number, otherPage: number) => number;
export type Typical<Page> = {
  pages: readonly Page[];
  directionsRemoved: number;
};
export type CompareTexts = (
  texts: readonly string[],
  typical: Typical<string>,
) => Promise<HowAlike>;
export type ModelFile = { url: string; sha256: string };
export type Candidate = {
  name: string;
  files: readonly ModelFile[];
  load: (folder: string) => Promise<CompareTexts>;
};

const potion =
  "https://huggingface.co/minishlab/potion-base-8M/resolve/bf8b056651a2c21b8d2565580b8569da283cab23";
const miniLm =
  "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9";
const bgeSmall =
  "https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3";
const gteSmall =
  "https://huggingface.co/Xenova/gte-small/resolve/5927d1727bb12db490052a1b33265ad78058de08";

export const candidates: readonly Candidate[] = [
  {
    name: "plain word matching",
    files: [],
    load: () => Promise.resolve(compareWords),
  },
  {
    name: "potion-base-8M",
    files: [
      {
        url: `${potion}/model.safetensors`,
        sha256:
          "f65d0f325faadc1e121c319e2faa41170d3fa07d8c89abd48ca5358d9a223de2",
      },
      {
        url: `${potion}/tokenizer.json`,
        sha256:
          "e67e803f624fb4d67dea1c730d06e1067e1b14d830e2c2202569e3ef0f70bb50",
      },
      {
        url: `${potion}/tokenizer_config.json`,
        sha256:
          "6725995e3ab3039857ff5bd99178a7cdf42863abb04449e7bb31feb1f55fe567",
      },
    ],
    load: loadStaticModel,
  },
  {
    name: "all-MiniLM-L6-v2",
    files: [
      {
        url: `${miniLm}/onnx/model_quantized.onnx`,
        sha256:
          "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
      },
      {
        url: `${miniLm}/tokenizer.json`,
        sha256:
          "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
      },
      {
        url: `${miniLm}/tokenizer_config.json`,
        sha256:
          "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
      },
    ],
    load: (folder) => loadSentenceModel(folder, "mean"),
  },
  {
    name: "bge-small-en-v1.5",
    files: [
      {
        url: `${bgeSmall}/onnx/model_quantized.onnx`,
        sha256:
          "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4",
      },
      {
        url: `${bgeSmall}/tokenizer.json`,
        sha256:
          "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66",
      },
      {
        url: `${bgeSmall}/tokenizer_config.json`,
        sha256:
          "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
      },
    ],
    load: (folder) => loadSentenceModel(folder, "first"),
  },
  {
    name: "gte-small",
    files: [
      {
        url: `${gteSmall}/onnx/model_quantized.onnx`,
        sha256:
          "18dec105109b6004369799ca4761fb8fb413c64172c02147bcfac186b5c5f6cb",
      },
      {
        url: `${gteSmall}/tokenizer.json`,
        sha256:
          "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
      },
      {
        url: `${gteSmall}/tokenizer_config.json`,
        sha256:
          "73687f47b47aedc8bfa8712f7e6616450058f1f1bb3d5e5861f8a92964d6467a",
      },
    ],
    load: (folder) => loadSentenceModel(folder, "mean"),
  },
];

export function candidateNamed(name: string): Candidate {
  const candidate = candidates.find((candidate) => candidate.name === name);
  if (!candidate) throw new Error(`There is no candidate named "${name}"`);
  return candidate;
}
