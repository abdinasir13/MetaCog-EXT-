import { isObject } from "./domain/session.ts";

export function toSavedVectors(
  vectors: ReadonlyMap<string, Float32Array>,
): Record<string, string> {
  return Object.fromEntries(
    Array.from(vectors, ([text, { buffer, byteOffset, byteLength }]) => [
      text,
      btoa(
        String.fromCharCode(...new Uint8Array(buffer, byteOffset, byteLength)),
      ),
    ]),
  );
}

export function fromSavedVectors(saved: unknown): Map<string, Float32Array> {
  if (!isObject(saved)) return new Map();
  return new Map(
    Object.entries(saved).flatMap(([text, numbers]) =>
      typeof numbers === "string" ? [[text, toVector(numbers)]] : [],
    ),
  );
}

function toVector(numbers: string): Float32Array {
  return new Float32Array(
    Uint8Array.from(atob(numbers), (byte) => byte.charCodeAt(0)).buffer,
  );
}
