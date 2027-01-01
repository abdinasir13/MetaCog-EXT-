import type { HowAlike } from "./candidates.ts";

export function sumRows(rows: readonly Float32Array[]): Float32Array {
  const sum = new Float32Array(rows[0]?.length ?? 0);
  for (const row of rows) row.forEach((value, i) => (sum[i] += value));
  return sum;
}

export function toLengthOne(vector: Float32Array): Float32Array {
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
}

export function howAlikeVectors(
  vectors: readonly Float32Array[],
  typicalVectors: readonly Float32Array[],
): HowAlike {
  const typical = sumRows(typicalVectors).map(
    (value) => value / typicalVectors.length,
  );
  const directions = vectors.map((vector) =>
    toLengthOne(vector.map((value, i) => value - (typical[i] ?? 0))),
  );
  return (page, otherPage) =>
    directions[page].reduce(
      (sum, value, i) => sum + value * (directions[otherPage][i] ?? 0),
      0,
    );
}
