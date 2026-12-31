import { setImmediate as settle } from "node:timers/promises";
import { expect, onTestFinished, test } from "vitest";
import { oneAtATime, oncePerFrame } from "../../src/scheduling.ts";

test("calls made during a run cause exactly one more run after it", async () => {
  const { runs, startRun } = heldRuns();
  const read = oneAtATime(startRun);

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
  const { runs, startRun } = heldRuns();
  const read = oneAtATime(startRun);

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

test("in every sequence of up to 6 events, two runs are never in progress at once", async () => {
  const failedRun = new Error("No tabs");
  const unexpected = unhandledErrors({ except: failedRun });
  const sequences = sequencesUpTo(6, ["request", "finish", "fail", "pause"]);
  const overlapping: string[] = [];

  for (const sequence of sequences) {
    const inProgress: PromiseWithResolvers<undefined>[] = [];
    const request = oneAtATime(() => {
      const run = Promise.withResolvers<undefined>();
      inProgress.push(run);
      if (inProgress.length > 1) overlapping.push(sequence.join(", "));
      return run.promise;
    });

    for (const event of sequence) {
      if (event === "request") void request();
      if (event === "finish") inProgress.shift()?.resolve(undefined);
      if (event === "fail") inProgress.shift()?.reject(failedRun);
      if (event === "pause") await settle();
    }
    await settle();
    while (inProgress.length > 0) {
      inProgress.shift()?.resolve(undefined);
      await settle();
    }
  }

  expect(sequences).toHaveLength(5460);
  expect(overlapping).toEqual([]);
  expect(unexpected).toEqual([]);
});

test("in every sequence of up to 6 events, a run starts after every request", async () => {
  const failedRun = new Error("No tabs");
  const unexpected = unhandledErrors({ except: failedRun });
  const sequences = sequencesUpTo(6, ["request", "finish", "fail", "pause"]);
  const lost: string[] = [];

  for (const sequence of sequences) {
    const inProgress: PromiseWithResolvers<undefined>[] = [];
    let runCount = 0;
    const request = oneAtATime(() => {
      const run = Promise.withResolvers<undefined>();
      inProgress.push(run);
      runCount += 1;
      return run.promise;
    });

    let runsBeforeLastRequest = -1;
    for (const event of sequence) {
      if (event === "request") {
        runsBeforeLastRequest = runCount;
        void request();
      }
      if (event === "finish") inProgress.shift()?.resolve(undefined);
      if (event === "fail") inProgress.shift()?.reject(failedRun);
      if (event === "pause") await settle();
    }
    await settle();
    while (inProgress.length > 0) {
      inProgress.shift()?.resolve(undefined);
      await settle();
    }
    if (runCount <= runsBeforeLastRequest) lost.push(sequence.join(", "));
  }

  expect(sequences).toHaveLength(5460);
  expect(lost).toEqual([]);
  expect(unexpected).toEqual([]);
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

function heldRuns() {
  const runs: PromiseWithResolvers<undefined>[] = [];
  const startRun = () => {
    const run = Promise.withResolvers<undefined>();
    runs.push(run);
    return run.promise;
  };
  return { runs, startRun };
}

function heldFrames() {
  const frames: (() => void)[] = [];
  const requestFrame = (callback: () => void) => {
    frames.push(callback);
  };
  return { frames, requestFrame };
}

function sequencesUpTo<const T>(length: number, events: readonly T[]): T[][] {
  if (length === 0) return [];
  const shorter = sequencesUpTo(length - 1, events);
  return [
    ...events.map((event) => [event]),
    ...shorter.flatMap((sequence) =>
      events.map((event) => [...sequence, event]),
    ),
  ];
}

function unhandledErrors({ except }: { except: Error }): unknown[] {
  const errors: unknown[] = [];
  const collect = (error: unknown) => {
    if (error !== except) errors.push(error);
  };
  const usual = process.listeners("unhandledRejection");
  process.removeAllListeners("unhandledRejection");
  process.on("unhandledRejection", collect);
  onTestFinished(() => {
    process.off("unhandledRejection", collect);
    for (const listener of usual) process.on("unhandledRejection", listener);
  });
  return errors;
}
