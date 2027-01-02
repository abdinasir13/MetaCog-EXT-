import { expect, test } from "vitest";
import { separateWeights, takeMaskAsFloats } from "../../src/model-file.ts";

test("big weights are read from the original file, and everything else stays", () => {
  const name = part(8, Buffer.from("weights of layer 1"));
  const bigWeights = Buffer.alloc(2000, 7);
  const smallTensor = part(5, part(9, Buffer.alloc(8, 3)));
  const fixedLengthNumbers = Buffer.concat([
    Buffer.from([(1 << 3) | 1]),
    Buffer.alloc(8, 1),
    Buffer.from([(2 << 3) | 5]),
    Buffer.alloc(4, 2),
  ]);
  const version = Buffer.from([1 << 3, 0x96, 0x01]);
  const model = Buffer.concat([
    version,
    part(
      7,
      fixedLengthNumbers,
      part(5, name, part(9, bigWeights)),
      smallTensor,
    ),
  ]);

  const { modelWithoutWeights, externalData } = separateWeights(model);

  const [{ path, data }] = externalData;
  const place = [
    part(13, part(1, Buffer.from("location")), part(2, Buffer.from(path))),
    part(
      13,
      part(1, Buffer.from("offset")),
      part(2, Buffer.from(String(model.indexOf(bigWeights)))),
    ),
    part(13, part(1, Buffer.from("length")), part(2, Buffer.from("2000"))),
  ];
  const isElsewhere = Buffer.from([14 << 3, 1]);
  expect(Buffer.from(modelWithoutWeights)).toEqual(
    Buffer.concat([
      version,
      part(
        7,
        fixedLengthNumbers,
        part(5, name, ...place, isElsewhere),
        smallTensor,
      ),
    ]),
  );
  expect(data).toBe(model);
});

test("the mask is taken as floats, and the other inputs stay", () => {
  const wholeNumbers = Buffer.from([1 << 3, 7]);
  const floats = Buffer.from([1 << 3, 1]);
  const size = part(2, Buffer.from("any size"));
  const input = (name: string, kind: Buffer) =>
    part(11, part(1, Buffer.from(name)), part(2, part(1, kind, size)));
  const step = part(1, Buffer.from("a step"));
  const typeHint = part(13, Buffer.from("the mask holds whole numbers"));

  const changed = takeMaskAsFloats(
    part(
      7,
      step,
      input("input_ids", wholeNumbers),
      input("attention_mask", wholeNumbers),
      typeHint,
    ),
  );

  expect(Buffer.from(changed)).toEqual(
    part(
      7,
      step,
      input("input_ids", wholeNumbers),
      input("attention_mask", floats),
    ),
  );
});

test.each([
  ["has an unknown kind of field", [7]],
  ["ends in the middle of a number", [1 << 3, 0x96]],
])("a model file that %s gives an error that says what to do", (_, bytes) => {
  expect(() => separateWeights(Buffer.from(bytes))).toThrow(
    "The model file is damaged. Download it again",
  );
});

function part(number: number, ...contents: Buffer[]): Buffer {
  const content = Buffer.concat(contents);
  const length =
    content.length < 128
      ? [content.length]
      : [(content.length % 128) | 128, Math.floor(content.length / 128)];
  return Buffer.concat([Buffer.from([(number << 3) | 2, ...length]), content]);
}
