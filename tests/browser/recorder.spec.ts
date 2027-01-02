import {
  expect,
  openGroupedTabs,
  openTheTask,
  recordDrawing,
  test,
} from "../extension.ts";

test("a graph drawn before the recorder is installed is still recorded", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await openTheTask(metacog);
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
  await metacog.evaluate(() => {
    globalThis.latestDrawing = undefined;
  });

  await metacog.evaluate(recordDrawing);

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
});

test("a ring is recorded as a ring when a full title is drawn after it", async ({
  metacog,
}) => {
  const longTitle = "Every bus, tram, and ferry timetable ".repeat(3).trim();
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair", longTitle] });
  await openTheTask(metacog);
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair", expect.stringMatching(/^Every bus.*…$/)]);
  const [focused, pointed] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );
  await metacog.bringToFront();

  await metacog
    .locator("button:not([aria-roledescription])", { hasText: "Bike repair" })
    .focus();
  await metacog.mouse.move(pointed.x, pointed.y);

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toContain(longTitle);
  const rings = await metacog.evaluate(() =>
    globalThis.latestDrawing?.circles.filter(({ filled }) => !filled),
  );
  expect(rings).toEqual([
    expect.objectContaining({ x: focused.x, y: focused.y }),
  ]);
});
