import { join } from "node:path";
import type { ModelFile } from "./download.ts";

const source =
  "https://huggingface.co/Xenova/gte-small/resolve/5927d1727bb12db490052a1b33265ad78058de08";

export const gteSmallFolder = join(import.meta.dirname, "gte-small");
export const gteSmallFiles: readonly ModelFile[] = [
  {
    url: `${source}/onnx/model_quantized.onnx`,
    sha256: "18dec105109b6004369799ca4761fb8fb413c64172c02147bcfac186b5c5f6cb",
  },
  {
    url: `${source}/tokenizer.json`,
    sha256: "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
  },
  {
    url: `${source}/tokenizer_config.json`,
    sha256: "73687f47b47aedc8bfa8712f7e6616450058f1f1bb3d5e5861f8a92964d6467a",
  },
];
