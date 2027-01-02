import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import {
  createOnDeviceModel,
  type SavedVectors,
} from "../../src/on-device-model.ts";

const trains = {
  title: "Night trains to Vienna",
  address: "https://rail.example/night",
};
const sleeper = {
  title: "",
  address: "https://www.google.com/search?q=sleeper+train+tickets",
};
const bees = {
  title: "How bees make honey",
  address: "https://garden.example/bees",
};

test("pages about the same thing are more alike than pages about different things", async () => {
  const model = createOnDeviceModel(readFile);

  const howAlike = await model.comparePages([trains, sleeper, bees]);

  expect(howAlike(0, 1)).toBeGreaterThan(howAlike(0, 2) + 0.2);
  expect(howAlike(0, 1)).toBeGreaterThan(howAlike(1, 2) + 0.2);
});

test("comparing no pages works", async () => {
  const model = createOnDeviceModel(readFile);

  await expect(model.comparePages([])).resolves.toBeTypeOf("function");
});

test("the model's files are read once, even when two comparisons start together", async () => {
  const filesRead: string[] = [];
  const model = createOnDeviceModel((address) => {
    filesRead.push(address.href);
    return readFile(address);
  });

  const [first, second] = await Promise.all([
    model.comparePages([trains, sleeper]),
    model.comparePages([trains, sleeper]),
  ]);

  expect(first(0, 1)).toBe(second(0, 1));
  expect(filesRead).toHaveLength(new Set(filesRead).size);
});

test("when a file can't be read, the error surfaces and the next comparison tries again", async () => {
  let isBroken = true;
  const model = createOnDeviceModel((address) =>
    isBroken ? Promise.reject(new Error("no such file")) : readFile(address),
  );

  await expect(model.comparePages([trains])).rejects.toThrow("no such file");
  isBroken = false;

  await expect(model.comparePages([trains])).resolves.toBeTypeOf("function");
});

test("a page whose vector is saved isn't read again", async () => {
  const first = rememberVectors();
  await createOnDeviceModel(readFile, first.savedVectors).comparePages([bees]);
  const [[beesText, beesVector]] = first.saved;
  const second = rememberVectors([
    [beesText, beesVector],
    ["Night trains to Vienna rail night", beesVector],
  ]);
  const restarted = createOnDeviceModel(readFile, second.savedVectors);

  const howAlike = await restarted.comparePages([trains, bees]);

  expect(howAlike(0, 1)).toBeCloseTo(1);
  expect(second.timesAdded()).toBe(0);
});

test("vectors are saved while pages are still being read", async () => {
  const pages = Array.from({ length: 30 }, (_, i) => ({
    ...trains,
    title: `Night train ${String(i)}`,
  }));
  const { saved, savedVectors, timesAdded } = rememberVectors();

  await createOnDeviceModel(readFile, savedVectors).comparePages(pages);

  expect(saved.size).toBe(pages.length);
  expect(timesAdded()).toBeGreaterThan(1);
});

test("the vector of a page that's no longer compared is removed", async () => {
  const { saved, savedVectors } = rememberVectors();
  const model = createOnDeviceModel(readFile, savedVectors);

  await model.comparePages([trains, bees]);
  await model.comparePages([bees, sleeper]);

  expect([...saved.keys()]).toEqual([
    "How bees make honey garden bees",
    "sleeper train tickets",
  ]);
});

function rememberVectors(before: readonly [string, Float32Array][] = []) {
  const saved = new Map(before);
  let timesAdded = 0;
  const savedVectors: SavedVectors = {
    load: () => Promise.resolve(new Map(saved)),
    add: (vectors) => {
      timesAdded += 1;
      for (const [text, vector] of vectors) saved.set(text, vector);
      return Promise.resolve();
    },
    remove: (texts) => {
      for (const text of texts) saved.delete(text);
      return Promise.resolve();
    },
  };
  return { saved, savedVectors, timesAdded: () => timesAdded };
}
