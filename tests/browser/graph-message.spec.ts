import { expect, openTabs, test } from "../extension.ts";

test("with no other tabs, the graph says so until one opens", async ({
  metacog,
}) => {
  const message = metacog.getByRole("status");
  await expect(message).toHaveText(
    "You have no other tabs open. When you open one, it appears here.",
  );
  await expect(message).toBeInViewport({ ratio: 1 });

  await openTabs(metacog, { thisWindow: ["Bike repair"] });

  await expect(message).toBeEmpty();
});

test.describe("with the model file missing", () => {
  test.use({ missingFile: ".onnx" });

  test("the graph says what happened and what to do next, and every open tab is still on it", async ({
    metacog,
  }) => {
    const message = metacog.getByRole("status");

    await openTabs(metacog, {
      thisWindow: ["Bike repair", "Night trains"],
      otherWindow: ["Garden plans"],
    });

    await expect(message).toContainText("can't group new tabs");
    await expect(message).toContainText("restart your browser");
    await expect(message).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        metacog.evaluate(() =>
          globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
        ),
      )
      .toEqual(["Bike repair", "Garden plans", "Night trains"]);
    const graph = await metacog.locator("canvas").boundingBox();
    const shown = await message.boundingBox();
    expect((graph?.y ?? 0) + (graph?.height ?? 0)).toBeLessThanOrEqual(
      shown?.y ?? 0,
    );

    await metacog.reload();

    await expect(message).toContainText("can't group new tabs");
    await expect(
      metacog.locator("button:not([aria-roledescription])", {
        hasText: "Night trains",
      }),
    ).toBeAttached();
  });
});
