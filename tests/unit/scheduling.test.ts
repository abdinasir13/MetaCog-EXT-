import { expect, test } from "vitest";
import { oneAtATime, oncePerFrame } from "../../src/scheduling.ts";

test("calls made during a run cause exactly one more run after it", async () => {
  const runs: PromiseWithResolvers<undefined>[] = [];
  const read = oneAtATime(() => {
    const run = Promise.withResolvers<undefined>();
    runs.push(run);
    return run.promise;
  });

  const reading = read();
  await Promise.all([read(), read(), read()]);
  expect(runs).toHaveLength(1);

  runs[0].resolve(undefined);
  await expect.poll(() => runs.length).toBe(2);
  runs[1].resolve(undefined);
  await reading;
  expect(runs).toHaveLength(2);
});

test("a call after a finished run starts a new one", async () => {
  let runCount = 0;
  const read = oneAtATime(() => {
    runCount += 1;
    return Promise.resolve();
  });

  await read();
  await read();

  expect(runCount).toBe(2);
});

test("a failed run is reported and doesn't block the next call", async () => {
  let runCount = 0;
  const read = oneAtATime(() => {
    runCount += 1;
    return runCount === 1
      ? Promise.reject(new Error("No tabs"))
      : Promise.resolve();
  });

  await expect(read()).rejects.toThrow("No tabs");
  await read();

  expect(runCount).toBe(2);
});

test("calls made during a failed run cause exactly one more run after it", async () => {
  const runs: PromiseWithResolvers<undefined>[] = [];
  const read = oneAtATime(() => {
    const run = Promise.withResolvers<undefined>();
    runs.push(run);
    return run.promise;
  });

  const reading = read();
  await Promise.all([read(), read()]);
  expect(runs).toHaveLength(1);

  runs[0].reject(new Error("No tabs"));
  await expect(reading).rejects.toThrow("No tabs");
  expect(runs).toHaveLength(2);

  const during = read();
  expect(runs).toHaveLength(2);
  runs[1].resolve(undefined);
  await during;
  await expect.poll(() => runs.length).toBe(3);
  runs[2].resolve(undefined);
});

test("many requests in one frame run once, when the frame comes", () => {
  const { frames, requestFrame } = heldFrames();
  let runCount = 0;
  const request = oncePerFrame(() => {
    runCount += 1;
  }, requestFrame);

  request();
  request();
  expect(runCount).toBe(0);
  expect(frames).toHaveLength(1);

  frames[0]();
  expect(runCount).toBe(1);
});

test("a request after the frame waits for the next frame", () => {
  const { frames, requestFrame } = heldFrames();
  let runCount = 0;
  const request = oncePerFrame(() => {
    runCount += 1;
  }, requestFrame);

  request();
  frames[0]();
  request();
  expect(frames).toHaveLength(2);

  frames[1]();
  expect(runCount).toBe(2);
});

test("a request made during a run gets a frame of its own", () => {
  const { frames, requestFrame } = heldFrames();
  const request = oncePerFrame(() => {
    if (frames.length === 1) request();
  }, requestFrame);

  request();
  frames[0]();

  expect(frames).toHaveLength(2);
});

function heldFrames() {
  const frames: (() => void)[] = [];
  const requestFrame = (callback: () => void) => {
    frames.push(callback);
  };
  return { frames, requestFrame };
}
