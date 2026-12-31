import { expect, test } from "vitest";
import { listenForInput, type GraphInput } from "../../src/input.ts";

test("pointing at a node reports its tab, and empty space reports none", () => {
  const canvas = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(inputEvent("pointermove", { offsetX: 30, offsetY: 40 }));
  canvas.dispatchEvent(inputEvent("pointermove", { offsetX: 40, offsetY: 30 }));

  expect(reports).toEqual([
    ["point", 1],
    ["point", undefined],
  ]);
});

test("the pointer leaving the graph reports no tab", () => {
  const canvas = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(
    inputEvent("pointerleave", { offsetX: 30, offsetY: 40 }),
  );

  expect(reports).toEqual([["point", undefined]]);
});

test("clicking a node selects its tab, and empty space selects nothing", () => {
  const canvas = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(inputEvent("click", { offsetX: 40, offsetY: 30 }));
  expect(reports).toEqual([]);

  canvas.dispatchEvent(inputEvent("click", { offsetX: 30, offsetY: 40 }));
  expect(reports).toEqual([["select", 1]]);
});

test("activating a node's button selects its own tab, wherever the pointer is", () => {
  const canvas = new EventTarget();
  const button = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
    button: { element: button, tabId: 2 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(
    inputEvent("click", { offsetX: 30, offsetY: 40, target: button }),
  );

  expect(reports).toEqual([["select", 2]]);
});

test("focus entering and leaving a node's button is reported", () => {
  const canvas = new EventTarget();
  const button = new EventTarget();
  const { input, reports } = recordingInput({
    button: { element: button, tabId: 2 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(inputEvent("focusin", { target: button }));
  canvas.dispatchEvent(inputEvent("focusout", { target: button }));

  expect(reports).toEqual([["focus", 2], ["blur"]]);
});

test.each([
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
])("%s moves %s without scrolling the page", (key, direction) => {
  const canvas = new EventTarget();
  const { input, reports } = recordingInput({});
  listenForInput(canvas, input);
  const press = inputEvent("keydown", { key });

  canvas.dispatchEvent(press);

  expect(press.defaultPrevented).toBe(true);
  expect(reports).toEqual([["arrow", direction]]);
});

test.each(["Tab", "Enter", " ", "a"])(
  "the key %j is left to the browser",
  (key) => {
    const canvas = new EventTarget();
    const { input, reports } = recordingInput({});
    listenForInput(canvas, input);
    const press = inputEvent("keydown", { key });

    canvas.dispatchEvent(press);

    expect(press.defaultPrevented).toBe(false);
    expect(reports).toEqual([]);
  },
);

function recordingInput({
  node,
  button,
}: {
  node?: { x: number; y: number; tabId: number };
  button?: { element: EventTarget; tabId: number };
}) {
  const reports: unknown[] = [];
  const input: GraphInput = {
    tabAt: ({ x, y }) =>
      x === node?.x && y === node.y ? node.tabId : undefined,
    tabOf: (target) => (target === button?.element ? button.tabId : undefined),
    onPoint: (tabId) => reports.push(["point", tabId]),
    onSelect: (tabId) => reports.push(["select", tabId]),
    onFocus: (tabId) => reports.push(["focus", tabId]),
    onBlur: () => reports.push(["blur"]),
    onArrow: (direction) => reports.push(["arrow", direction]),
  };
  return { input, reports };
}

function inputEvent(
  type: string,
  details: {
    offsetX?: number;
    offsetY?: number;
    target?: EventTarget;
    key?: string;
  },
): Event {
  const event = new Event(type, { cancelable: true });
  for (const [name, value] of Object.entries(details)) {
    Object.defineProperty(event, name, { value });
  }
  return event;
}
