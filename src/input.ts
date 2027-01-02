import type { Direction } from "./domain/focus.ts";
import type { NodeId } from "./domain/graph.ts";
import type { Point } from "./domain/layout.ts";

export type GraphInput = {
  tabAt: (point: Point) => NodeId | undefined;
  tabOf: (target: EventTarget | null) => NodeId | undefined;
  onPoint: (id: NodeId | undefined, at?: Point) => void;
  onSelect: (id: NodeId, at?: Point) => void;
  onRename: (id: NodeId) => void;
  onSelectNothing: () => void;
  onOpenMenu: (id: NodeId) => void;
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
  const placeOf = ({ offsetX, offsetY }: MouseEvent) => ({
    x: offsetX,
    y: offsetY,
  });

  canvas.addEventListener("pointermove", (event) => {
    const at = placeOf(event);
    input.onPoint(input.tabAt(at), at);
  });
  canvas.addEventListener("pointerleave", () => {
    input.onPoint(undefined);
  });
  canvas.addEventListener("click", (event) => {
    const isSecondOfDoubleClick = event.detail > 1;
    if (isSecondOfDoubleClick) return;
    const at = event.target === canvas ? placeOf(event) : undefined;
    const id = at ? input.tabAt(at) : input.tabOf(event.target);
    if (id === undefined) input.onSelectNothing();
    else input.onSelect(id, at);
  });
  canvas.addEventListener("contextmenu", (event) => {
    const id =
      event.target === canvas
        ? input.tabAt(placeOf(event))
        : input.tabOf(event.target);
    if (id === undefined) return;
    event.preventDefault();
    input.onOpenMenu(id);
  });
  canvas.addEventListener("focusin", (event) => {
    input.onFocus(input.tabOf(event.target));
  });
  canvas.addEventListener("focusout", input.onBlur);
  canvas.addEventListener("keydown", (event) => {
    const id = event.key === "F2" ? input.tabOf(event.target) : undefined;
    if (id !== undefined) {
      event.preventDefault();
      input.onRename(id);
      return;
    }
    const direction = arrowKeys.get(event.key);
    if (direction === undefined) return;
    event.preventDefault();
    input.onArrow(direction);
  });
}

export function listenForName(
  nameBox: Pick<HTMLInputElement, "addEventListener" | "value">,
  {
    onSave,
    onCancel,
  }: { onSave: (name: string) => void; onCancel: () => void },
): void {
  nameBox.addEventListener("keydown", (event) => {
    event.stopPropagation();
    const isChoosingCharacters = event.isComposing;
    if (isChoosingCharacters) return;
    if (event.key === "Enter") {
      event.preventDefault();
      onSave(nameBox.value);
    }
    if (event.key === "Escape") onCancel();
  });
  nameBox.addEventListener("blur", () => {
    onSave(nameBox.value);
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
