import { expect, openTabs, test } from "../extension.ts";

for (const { place, tabs } of [
  { place: "this window", tabs: { thisWindow: ["Bike repair"] } },
  { place: "another window", tabs: { otherWindow: ["Bike repair"] } },
]) {
  test(`a slow tab opened in ${place} has loaded before the test goes on`, async ({
    context,
    metacog,
  }) => {
    await context.addInitScript(() => {
      const loadedAtMs = performance.now() + 500;
      const isLoading = () => performance.now() < loadedAtMs;
      while (location.protocol === "data:" && isLoading());
    });

    await openTabs(metacog, tabs);

    const loaded = await metacog.evaluate(async () => {
      const complete = await chrome.tabs.query({ status: "complete" });
      return complete.map(({ title }) => title);
    });
    expect(loaded).toEqual(["MetaCog", "Bike repair"]);
  });
}
