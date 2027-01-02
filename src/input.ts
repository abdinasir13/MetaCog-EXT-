import type { Direction } from "./domain/focus.ts";
import type { NodeId } from "./domain/graph.ts";
import type { Point } from "./domain/layout.ts";

export type GraphInput = {
  tabAt: (point: Point) => NodeId | undefined;
  tabOf: (target: EventTarget | null) => NodeId | undefined;
  onPoint: (id: NodeId | undefined) => void;
  onSelect: (id: NodeId) => void;
  onSelectNothing: () => void;
  onFocus: (id: NodeId | undefined) => void;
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
  const nodeUnder = (event: MouseEvent) =>
    input.tabAt({ x: event.offsetX, y: event.offsetY });

  canvas.addEventListener("pointermove", (event) => {
    input.onPoint(nodeUnder(event));
  });
  canvas.addEventListener("pointerleave", () => {
    input.onPoint(undefined);
  });
  canvas.addEventListener("click", (event) => {
    const isSecondOfDoubleClick = event.detail > 1;
    if (isSecondOfDoubleClick) return;
    const id =
      event.target === canvas ? nodeUnder(event) : input.tabOf(event.target);
    if (id === undefined) input.onSelectNothing();
    else input.onSelect(id);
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

export function listenForEscape(
  page: Pick<Window, "addEventListener">,
  onEscape: () => void,
): void {
  page.addEventListener("keydown", (event) => {
    if (event.key === "Escape") onEscape();
  });
}
