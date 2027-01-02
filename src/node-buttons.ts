import { nodeId, type GraphNode, type NodeId } from "./domain/graph.ts";

export type NodeButtons = {
  update: (
    nodes: readonly GraphNode[],
    entryId: NodeId | undefined,
    openedTaskId: NodeId | undefined,
  ) => void;
  focus: (id: NodeId) => void;
  idOf: (target: EventTarget | null) => NodeId | undefined;
};

export function createNodeButtons(canvas: HTMLCanvasElement): NodeButtons {
  const buttons = new Map<NodeId, HTMLButtonElement>();

  return {
    update(nodes, entryId, openedTaskId) {
      const shown = new Set(nodes.map((node) => nodeId(node)));
      for (const [id, button] of buttons) {
        if (shown.has(id)) continue;
        buttons.delete(id);
        button.remove();
      }
      for (const node of nodes) {
        const id = nodeId(node);
        const button = buttons.get(id) ?? document.createElement("button");
        if (button.textContent !== node.title) button.textContent = node.title;
        button.tabIndex = id === entryId ? 0 : -1;
        const isClosedSearch =
          "searchId" in node && node.openTabId === undefined;
        button.ariaHasPopup = isClosedSearch ? null : "menu";
        if ("searchId" in node) button.ariaRoleDescription = "search";
        if ("taskId" in node) {
          const { tabCount } = node;
          button.ariaKeyShortcuts = "F2";
          button.ariaRoleDescription = "task";
          button.ariaExpanded = String(id === openedTaskId);
          button.ariaDescription = `${String(tabCount)} open ${tabCount === 1 ? "tab" : "tabs"}`;
        }
        if (buttons.has(id)) continue;
        buttons.set(id, button);
        canvas.append(button);
      }
    },
    focus(id) {
      buttons.get(id)?.focus({ preventScroll: true });
    },
    idOf(target) {
      for (const [id, button] of buttons) {
        if (button === target) return id;
      }
      return undefined;
    },
  };
}
