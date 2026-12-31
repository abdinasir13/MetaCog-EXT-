import type { Direction } from "./domain/focus.ts";
import type { Point } from "./domain/layout.ts";

export type GraphInput = {
  tabAt: (point: Point) => number | undefined;
  tabOf: (target: EventTarget | null) => number | undefined;
  onPoint: (tabId: number | undefined) => void;
  onSelect: (tabId: number) => void;
  onFocus: (tabId: number | undefined) => void;
  onBlur: () => void;
  onArrow: (direction: Direction) => void;
};

const arrowKeys = new Map<string, Direction>([
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
]);

export function listenForInput(
  canvas: Pick<HTMLCanvasElement, "addEventListener">,
  input: GraphInput,
): void {
  const tabUnder = (event: MouseEvent) =>
    input.tabAt({ x: event.offsetX, y: event.offsetY });

  canvas.addEventListener("pointermove", (event) => {
    input.onPoint(tabUnder(event));
  });
  canvas.addEventListener("pointerleave", () => {
    input.onPoint(undefined);
  });
  canvas.addEventListener("click", (event) => {
    const tabId =
      event.target === canvas ? tabUnder(event) : input.tabOf(event.target);
    if (tabId !== undefined) input.onSelect(tabId);
  });
  canvas.addEventListener("focusin", (event) => {
    input.onFocus(input.tabOf(event.target));
  });
  canvas.addEventListener("focusout", input.onBlur);
  canvas.addEventListener("keydown", (event) => {
    const direction = arrowKeys.get(event.key);
    if (direction === undefined) return;
    event.preventDefault();
    input.onArrow(direction);
  });
}
