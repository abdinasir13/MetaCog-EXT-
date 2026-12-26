import {
  drawnTitles,
  expect,
  pageTitled,
  recordDrawing,
  test,
} from "../extension.ts";

test("a graph drawn before the recorder is installed is still recorded", async ({
  metacog,
}) => {
  await metacog.evaluate(
    (url) => chrome.tabs.create({ url, active: false }),
    pageTitled("Bike repair"),
  );
  await expect.poll(() => drawnTitles(metacog)).toEqual(["Bike repair"]);
  await metacog.evaluate(() => {
    globalThis.latestDrawing = undefined;
  });

  await metacog.evaluate(recordDrawing);

  await expect.poll(() => drawnTitles(metacog)).toEqual(["Bike repair"]);
});
