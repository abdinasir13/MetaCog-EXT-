import type { HowAlike, Typical } from "./candidates.ts";

const stepsToFindDirection = 50;

export function sumRows(rows: readonly Float32Array[]): Float32Array {
  const sum = new Float32Array(rows[0]?.length ?? 0);
  for (const row of rows) addTo(sum, row, 1);
  return sum;
}

export function toLengthOne(vector: Float32Array): Float32Array {
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
}

export function howAlikeVectors(
  vectors: readonly Float32Array[],
  typical: Typical<Float32Array>,
): HowAlike {
  const average = sumRows(typical.pages).map(
    (value) => value / typical.pages.length,
  );
  const withoutAverage = (vector: Float32Array) =>
    vector.map((value, i) => value - (average[i] ?? 0));
  const directions = biggestDirections(
    howNumbersVaryTogether(typical.pages.map(withoutAverage)),
    typical.directionsRemoved,
  );
  const distinct = vectors.map((vector) =>
    toLengthOne(
      directions.reduce(
        (rest, direction) => add(rest, direction, -product(rest, direction)),
        withoutAverage(vector),
      ),
    ),
  );
  return (page, otherPage) => product(distinct[page], distinct[otherPage]);
}

function howNumbersVaryTogether(
  vectors: readonly Float32Array[],
): Float32Array[] {
  const width = vectors[0]?.length ?? 0;
  const rows = Array.from({ length: width }, () => new Float32Array(width));
  for (const vector of vectors) {
    vector.forEach((value, i) => {
      addTo(rows[i], vector, value);
    });
  }
  return rows;
}

function biggestDirections(
  rows: readonly Float32Array[],
  count: number,
): Float32Array[] {
  if (count === 0) return [];
  const step = (direction: Float32Array) =>
    Float32Array.from(rows, (row) => product(row, direction));
  let direction = rows.reduce((longest, row) =>
    product(row, row) > product(longest, longest) ? row : longest,
  );
  for (let steps = 0; steps < stepsToFindDirection; steps++) {
    direction = toLengthOne(step(direction));
  }
  const shared = step(direction);
  const rest = rows.map((row, i) => add(row, shared, -direction[i]));
  return [direction, ...biggestDirections(rest, count - 1)];
}

function add(
  vector: Float32Array,
  otherVector: Float32Array,
  times: number,
): Float32Array {
  const sum = vector.slice();
  addTo(sum, otherVector, times);
  return sum;
}

function addTo(
  vector: Float32Array,
  otherVector: Float32Array,
  times: number,
): void {
  for (let i = 0; i < vector.length; i++) vector[i] += times * otherVector[i];
}

function product(vector: Float32Array, otherVector: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < vector.length; i++) sum += vector[i] * otherVector[i];
  return sum;
}
