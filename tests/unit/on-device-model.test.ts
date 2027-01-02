import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { createOnDeviceModel } from "../../src/on-device-model.ts";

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
