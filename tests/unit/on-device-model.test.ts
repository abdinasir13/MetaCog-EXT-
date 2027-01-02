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
  const { saves, savedVectors } = rememberSaves();
  await createOnDeviceModel(readFile, savedVectors).comparePages([bees]);
  const [[beesText, beesVector]] = saves[0];
  const trainsText = "Night trains to Vienna rail night";
  const restarted = createOnDeviceModel(readFile, {
    ...savedVectors,
    load: () =>
      Promise.resolve(
        new Map([
          [beesText, beesVector],
          [trainsText, beesVector],
        ]),
      ),
  });

  const howAlike = await restarted.comparePages([trains, bees]);

  expect(howAlike(0, 1)).toBeCloseTo(1);
  expect(saves).toHaveLength(1);
});

test("vectors are saved while pages are still being read", async () => {
  const pages = Array.from({ length: 30 }, (_, i) => ({
    ...trains,
    title: `Night train ${String(i)}`,
  }));
  const { saves, savedVectors } = rememberSaves();

  await createOnDeviceModel(readFile, savedVectors).comparePages(pages);

  expect(saves[0].size).toBeLessThan(pages.length);
  expect(saves.at(-1)?.size).toBe(pages.length);
});

test("the vector of a page that's no longer compared is forgotten", async () => {
  const { saves, savedVectors } = rememberSaves();
  const model = createOnDeviceModel(readFile, savedVectors);

  await model.comparePages([trains, bees]);
  await model.comparePages([bees, sleeper]);

  expect([...(saves.at(-1)?.keys() ?? [])].toSorted()).toEqual([
    "How bees make honey garden bees",
    "sleeper train tickets",
  ]);
});

function rememberSaves() {
  const saves: Map<string, Float32Array>[] = [];
  const savedVectors: SavedVectors = {
    load: () => Promise.resolve(new Map()),
    save: (vectors) => {
      saves.push(new Map(vectors));
      return Promise.resolve();
    },
  };
  return { saves, savedVectors };
}
