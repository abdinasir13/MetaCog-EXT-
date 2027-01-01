import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Candidate, ModelFile } from "./candidates.ts";

const modelsFolder = join(import.meta.dirname, "models");

export async function download({ name, files }: Candidate): Promise<string> {
  const folder = join(modelsFolder, name);
  await mkdir(folder, { recursive: true });
  for (const file of files) await downloadFile(file, folder);
  return folder;
}

async function downloadFile(file: ModelFile, folder: string): Promise<void> {
  const path = join(folder, basename(file.url));
  if (existsSync(path)) {
    checkFingerprint(await readFile(path), file);
    return;
  }
  const response = await fetch(file.url);
  if (!response.ok) {
    throw new Error(`${file.url} answered ${String(response.status)}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  checkFingerprint(bytes, file);
  await writeFile(`${path}.part`, bytes);
  await rename(`${path}.part`, path);
}

export function checkFingerprint(
  bytes: Uint8Array,
  { url, sha256 }: ModelFile,
): void {
  const found = createHash("sha256").update(bytes).digest("hex");
  if (found !== sha256) {
    throw new Error(
      `${url} has changed: expected fingerprint ${sha256}, found ${found}. Delete the downloaded copy and try again`,
    );
  }
}
