import { expect, test } from "vitest";
import { listenForInput } from "../../src/input.ts";

const nodeTabId = 1;
const buttonTabId = 2;
const onNode = { offsetX: 30, offsetY: 40 };
const onEmptySpace = { offsetX: 40, offsetY: 30 };

function startListening() {
  const canvas = new EventTarget();
  const button = new EventTarget();
  const reports: unknown[] = [];
  listenForInput(canvas, {
    tabAt: ({ x, y }) => (x === 30 && y === 40 ? nodeTabId : undefined),
    tabOf: (target) => (target === button ? buttonTabId : undefined),
    onPoint: (tabId) => reports.push(["point", tabId]),
    onSelect: (tabId) => reports.push(["select", tabId]),
    onFocus: (tabId) => reports.push(["focus", tabId]),
    onBlur: () => reports.push(["blur"]),
    onArrow: (direction) => reports.push(["arrow", direction]),
  });

  function send(type: string, details: object = {}): Event {
    const event = new Event(type, { cancelable: true });
    for (const [name, value] of Object.entries(details)) {
      Object.defineProperty(event, name, { value });
    }
    canvas.dispatchEvent(event);
    return event;
  }

  return { button, reports, send };
}

test("pointing at a node reports its tab, and empty space reports none", () => {
  const { reports, send } = startListening();
  send("pointermove", onNode);
  send("pointermove", onEmptySpace);
  expect(reports).toEqual([
    ["point", nodeTabId],
    ["point", undefined],
  ]);
});

test("the pointer leaving the graph reports no tab", () => {
  const { reports, send } = startListening();
  send("pointerleave", onNode);
  expect(reports).toEqual([["point", undefined]]);
});

test("clicking a node selects its tab, and empty space selects nothing", () => {
  const { reports, send } = startListening();
  send("click", onEmptySpace);
  expect(reports).toEqual([]);
  send("click", onNode);
  expect(reports).toEqual([["select", nodeTabId]]);
});

test("activating a node's button selects its own tab, wherever the pointer is", () => {
  const { button, reports, send } = startListening();
  send("click", { ...onNode, target: button });
  expect(reports).toEqual([["select", buttonTabId]]);
});

test("focus entering and leaving a node's button is reported", () => {
  const { button, reports, send } = startListening();
  send("focusin", { target: button });
  send("focusout", { target: button });
  expect(reports).toEqual([["focus", buttonTabId], ["blur"]]);
});

test.each([
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
])("%s moves %s without scrolling the page", (key, direction) => {
  const { reports, send } = startListening();
  expect(send("keydown", { key }).defaultPrevented).toBe(true);
  expect(reports).toEqual([["arrow", direction]]);
});

test.each(["Tab", "Enter", " ", "a"])(
  "the key %j is left to the browser",
  (key) => {
    const { reports, send } = startListening();
    expect(send("keydown", { key }).defaultPrevented).toBe(false);
    expect(reports).toEqual([]);
  },
);
