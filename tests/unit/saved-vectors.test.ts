import { expect, test } from "vitest";
import { fromSavedVectors, toSavedVectors } from "../../src/saved-vectors.ts";

test("vectors come back exactly as they were saved", () => {
  const all = new Float32Array([9, 0.1, -2.5, 1e-9, 9]);
  const vectors = new Map([
    ["night trains", new Float32Array([0.3, -0.7, 0])],
    ["part of a longer list", all.subarray(1, 4)],
  ]);

  const saved: unknown = JSON.parse(JSON.stringify(toSavedVectors(vectors)));

  expect(fromSavedVectors(saved)).toEqual(
    new Map([
      ["night trains", new Float32Array([0.3, -0.7, 0])],
      ["part of a longer list", new Float32Array([0.1, -2.5, 1e-9])],
    ]),
  );
});

test.each([undefined, null, "vectors", { "night trains": 5 }])(
  "%j holds no vectors",
  (saved) => {
    expect(fromSavedVectors(saved)).toEqual(new Map());
  },
);
