const keyStart = "vector of ";

export function vectorKey(text: string): string {
  return keyStart + text;
}

export function toSavedVectors(
  vectors: ReadonlyMap<string, Float32Array>,
): Record<string, string> {
  return Object.fromEntries(
    Array.from(vectors, ([text, { buffer, byteOffset, byteLength }]) => [
      vectorKey(text),
      btoa(
        String.fromCharCode(...new Uint8Array(buffer, byteOffset, byteLength)),
      ),
    ]),
  );
}

export function fromSavedVectors(
  saved: Record<string, unknown>,
): Map<string, Float32Array> {
  return new Map(
    Object.entries(saved).flatMap(([key, numbers]) =>
      key.startsWith(keyStart) && typeof numbers === "string"
        ? [[key.slice(keyStart.length), toVector(numbers)]]
        : [],
    ),
  );
}

function toVector(numbers: string): Float32Array {
  return new Float32Array(
    Uint8Array.from(atob(numbers), (byte) => byte.charCodeAt(0)).buffer,
  );
}
