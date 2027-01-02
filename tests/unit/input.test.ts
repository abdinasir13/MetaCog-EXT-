import { expect, test } from "vitest";
import {
  listenForInput,
  listenForEscape,
  listenForName,
  type GraphInput,
} from "../../src/input.ts";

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
  expect(reports).toEqual([["select nothing"]]);

  canvas.dispatchEvent(inputEvent("click", { offsetX: 30, offsetY: 40 }));
  expect(reports).toEqual([["select nothing"], ["select", 1]]);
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

test("the second click of a double-click is ignored, on a node and on empty space", () => {
  const canvas = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
  });
  listenForInput(canvas, input);

  for (const detail of [1, 2]) {
    canvas.dispatchEvent(
      inputEvent("click", { offsetX: 30, offsetY: 40, detail }),
    );
    canvas.dispatchEvent(
      inputEvent("click", { offsetX: 40, offsetY: 30, detail }),
    );
  }

  expect(reports).toEqual([["select", 1], ["select nothing"]]);
});

test("right-clicking a node opens its menu, and empty space keeps the browser's own", () => {
  const canvas = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
  });
  listenForInput(canvas, input);
  const onSpace = inputEvent("contextmenu", { offsetX: 40, offsetY: 30 });
  const onNode = inputEvent("contextmenu", { offsetX: 30, offsetY: 40 });

  canvas.dispatchEvent(onSpace);
  canvas.dispatchEvent(onNode);

  expect(reports).toEqual([["open menu", 1]]);
  expect(onSpace.defaultPrevented).toBe(false);
  expect(onNode.defaultPrevented).toBe(true);
});

test("the keyboard opens the menu of the focused node, wherever the pointer is", () => {
  const canvas = new EventTarget();
  const button = new EventTarget();
  const { input, reports } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
    button: { element: button, tabId: 2 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(
    inputEvent("contextmenu", { offsetX: 30, offsetY: 40, target: button }),
  );

  expect(reports).toEqual([["open menu", 2]]);
});

test("Esc is heard anywhere on the page, and no other key counts as it", () => {
  const page = new EventTarget();
  let timesPressed = 0;
  listenForEscape(page, () => (timesPressed += 1));

  for (const key of ["Enter", "Tab", "ArrowLeft", "e"]) {
    page.dispatchEvent(inputEvent("keydown", { key }));
  }
  expect(timesPressed).toBe(0);

  page.dispatchEvent(inputEvent("keydown", { key: "Escape" }));
  expect(timesPressed).toBe(1);
});

test("pointing and clicking report where, and a node's button has no place", () => {
  const canvas = new EventTarget();
  const button = new EventTarget();
  const places: unknown[] = [];
  const { input } = recordingInput({
    node: { x: 30, y: 40, tabId: 1 },
    button: { element: button, tabId: 1 },
  });
  listenForInput(canvas, {
    ...input,
    onPoint: (_, at) => places.push(at),
    onSelect: (_, at) => places.push(at),
  });
  const at = { offsetX: 30, offsetY: 40 };

  canvas.dispatchEvent(inputEvent("pointermove", at));
  canvas.dispatchEvent(inputEvent("click", at));
  canvas.dispatchEvent(inputEvent("click", { ...at, target: button }));

  expect(places).toEqual([{ x: 30, y: 40 }, { x: 30, y: 40 }, undefined]);
});

test("F2 renames the node whose button has focus, and does nothing elsewhere", () => {
  const canvas = new EventTarget();
  const button = new EventTarget();
  const { input, reports } = recordingInput({
    button: { element: button, tabId: 2 },
  });
  listenForInput(canvas, input);

  canvas.dispatchEvent(inputEvent("keydown", { key: "F2" }));
  expect(reports).toEqual([]);

  canvas.dispatchEvent(inputEvent("keydown", { key: "F2", target: button }));
  expect(reports).toEqual([["rename", 2]]);
});

test("Enter or leaving the name box saves the name, and Esc cancels", () => {
  const { nameBox, reports } = recordingNameBox("Trip to Oslo");

  nameBox.dispatchEvent(inputEvent("keydown", { key: "T" }));
  expect(reports).toEqual([]);

  nameBox.dispatchEvent(inputEvent("keydown", { key: "Enter" }));
  nameBox.dispatchEvent(new Event("blur"));
  nameBox.dispatchEvent(inputEvent("keydown", { key: "Escape" }));
  expect(reports).toEqual([
    ["save", "Trip to Oslo"],
    ["save", "Trip to Oslo"],
    ["cancel"],
  ]);
});

test("Enter and Esc in the name box do nothing while characters are being chosen", () => {
  const { nameBox, reports } = recordingNameBox("東京");

  for (const key of ["Enter", "Escape"]) {
    nameBox.dispatchEvent(inputEvent("keydown", { key, isComposing: true }));
  }

  expect(reports).toEqual([]);
});

function recordingNameBox(value: string) {
  const reports: unknown[] = [];
  const nameBox = Object.assign(new EventTarget(), { value });
  listenForName(nameBox, {
    onSave: (name) => reports.push(["save", name]),
    onCancel: () => reports.push(["cancel"]),
  });
  return { nameBox, reports };
}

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
    onRename: (tabId) => reports.push(["rename", tabId]),
    onSelectNothing: () => reports.push(["select nothing"]),
    onOpenMenu: (tabId) => reports.push(["open menu", tabId]),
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
    detail?: number;
    isComposing?: boolean;
  },
): Event {
  const event = new Event(type, { cancelable: true });
  for (const [name, value] of Object.entries(details)) {
    Object.defineProperty(event, name, { value });
  }
  return event;
}
