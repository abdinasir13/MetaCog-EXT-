type Field = { number: number; start: number; end: number; value: Uint8Array };

const graphInModel = 7;
const tensorInGraph = 5;
const weightsInTensor = 9;
const placeInTensor = 13;
const isElsewhereInTensor = 14;
const smallestToMoveBytes = 1024;
const fileName = "weights";
const damagedFile = "The model file is damaged. Download it again";

export function separateWeights(model: Uint8Array): {
  modelWithoutWeights: Uint8Array;
  externalData: { path: string; data: Uint8Array }[];
} {
  const modelWithoutWeights = replaceFields(model, graphInModel, (graph) =>
    replaceFields(graph, tensorInGraph, (tensor) =>
      pointToWeights(tensor, model),
    ),
  );
  return {
    modelWithoutWeights,
    externalData: [{ path: fileName, data: model }],
  };
}

function pointToWeights(tensor: Uint8Array, model: Uint8Array): Uint8Array {
  const fields = readFields(tensor);
  const weights = fields.find(({ number }) => number === weightsInTensor);
  if (!weights || weights.value.length < smallestToMoveBytes) return tensor;
  const place = {
    location: fileName,
    offset: String(weights.value.byteOffset - model.byteOffset),
    length: String(weights.value.length),
  };
  return join([
    tensor.subarray(0, weights.start),
    tensor.subarray(weights.end),
    ...Object.entries(place).map(([name, value]) =>
      writeBytes(
        placeInTensor,
        join([writeText(1, name), writeText(2, value)]),
      ),
    ),
    Uint8Array.of(isElsewhereInTensor << 3, 1),
  ]);
}

function replaceFields(
  message: Uint8Array,
  number: number,
  replace: (value: Uint8Array) => Uint8Array,
): Uint8Array {
  return join(
    readFields(message).map((field) =>
      field.number === number
        ? writeBytes(number, replace(field.value))
        : message.subarray(field.start, field.end),
    ),
  );
}

function readFields(message: Uint8Array): Field[] {
  const fields: Field[] = [];
  let at = 0;
  const readNumber = () => {
    let number = 0;
    for (let scale = 1; ; scale *= 128) {
      if (at >= message.length) throw new Error(damagedFile);
      const byte = message[at++];
      number += (byte & 127) * scale;
      if (byte < 128) return number;
    }
  };
  while (at < message.length) {
    const start = at;
    const tag = readNumber();
    const length = lengthOfValue(tag & 7, readNumber);
    const value = message.subarray(at, at + length);
    at += length;
    fields.push({ number: tag >>> 3, start, end: at, value });
  }
  return fields;
}

function lengthOfValue(kind: number, readNumber: () => number): number {
  switch (kind) {
    case 0:
      readNumber();
      return 0;
    case 1:
      return 8;
    case 2:
      return readNumber();
    case 5:
      return 4;
    default:
      throw new Error(damagedFile);
  }
}

function writeText(number: number, text: string): Uint8Array {
  return writeBytes(number, new TextEncoder().encode(text));
}

function writeBytes(number: number, value: Uint8Array): Uint8Array {
  const start = [(number << 3) | 2];
  let length = value.length;
  for (; length > 127; length = Math.floor(length / 128)) {
    start.push((length % 128) | 128);
  }
  return join([Uint8Array.from([...start, length]), value]);
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(
    parts.reduce((length, part) => length + part.length, 0),
  );
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}
