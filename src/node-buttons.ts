import type { TabNode } from "./domain/graph.ts";

export type NodeButtons = {
  update: (nodes: readonly TabNode[], entryTabId: number | undefined) => void;
  focus: (tabId: number) => void;
  tabIdOf: (target: EventTarget | null) => number | undefined;
};

export function createNodeButtons(canvas: HTMLCanvasElement): NodeButtons {
  const buttons = new Map<number, HTMLButtonElement>();

  return {
    update(nodes, entryTabId) {
      const open = new Set(nodes.map(({ tabId }) => tabId));
      for (const [tabId, button] of buttons) {
        if (open.has(tabId)) continue;
        buttons.delete(tabId);
        button.remove();
      }
      for (const { tabId, title } of nodes) {
        const button = buttons.get(tabId) ?? document.createElement("button");
        if (button.textContent !== title) button.textContent = title;
        button.tabIndex = tabId === entryTabId ? 0 : -1;
        if (buttons.has(tabId)) continue;
        buttons.set(tabId, button);
        canvas.append(button);
      }
    },
    focus(tabId) {
      buttons.get(tabId)?.focus({ preventScroll: true });
    },
    tabIdOf(target) {
      for (const [tabId, button] of buttons) {
        if (button === target) return tabId;
      }
      return undefined;
    },
  };
}
