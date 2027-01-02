import { expect, test } from "vitest";
import { graphMessage } from "../../src/domain/graph-message.ts";

test.each([true, false])(
  "with no nodes, the graph says no tabs are open (can group: %s)",
  (canGroup) => {
    expect(graphMessage(0, canGroup)?.text).toBe(
      "You have no other tabs open. When you open one, it appears here.",
    );
  },
);

test("with one node and a working model, the graph has no message", () => {
  expect(graphMessage(1, true)).toBeUndefined();
});

test("with one node and a model that isn't working, the graph says what happened and what to do next", () => {
  const text = graphMessage(1, false)?.text;

  expect(text).toContain("can't group new tabs");
  expect(text).toContain("on-device model isn't working");
  expect(text).toContain("restart your browser");
});
