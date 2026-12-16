import {
  graphPage,
  listOpenTabs,
  onTabsChanged,
  selectTab,
} from "./browser-tabs.ts";
import { draw } from "./drawing.ts";
import { nearestNode, nextNode, type Direction } from "./focus.ts";
import { buildGraph, type TabNode } from "./graph.ts";
import {
  layOut,
  nodeAt,
  updateLayout,
  type Layout,
  type Size,
} from "./layout.ts";
import { createNodeButtons } from "./node-buttons.ts";

const arrowKeys = new Map<string, Direction>([
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
]);

function startGraph(
  canvas: HTMLCanvasElement,
  pen: CanvasRenderingContext2D,
): void {
  const buttons = createNodeButtons(canvas);
  let size: Size = { width: 0, height: 0 };
  let layout: Layout = layOut([], [], { width: 1, height: 1 });
  let graph: TabNode[] = [];
  let pointedTabId: number | undefined;
  let entryTabId: number | undefined;
  let drawRequested = false;
  let readsWanted = 0;

  function focusedTabId(): number | undefined {
    return buttons.tabIdOf(document.activeElement);
  }

  function requestDraw(): void {
    if (drawRequested) return;
    drawRequested = true;
    requestAnimationFrame(() => {
      drawRequested = false;
      draw(pen, {
        layout,
        size,
        pixelRatio: devicePixelRatio,
        pointedTabId,
        focusedTabId: document.hasFocus() ? focusedTabId() : undefined,
      });
    });
  }

  function showGraph(nodes: TabNode[]): void {
    if (JSON.stringify(nodes) === JSON.stringify(graph)) return;
    const entry = layout.nodes.find(({ tabId }) => tabId === entryTabId);
    const hadFocus = focusedTabId() !== undefined;
    graph = nodes;
    layout = updateLayout(layout, graph, size);
    const isOpen = graph.some(({ tabId }) => tabId === entryTabId);
    if (!isOpen) {
      entryTabId = nearestNode(
        layout.nodes,
        entry ?? { x: size.width / 2, y: size.height / 2 },
      );
    }
    buttons.update(graph, entryTabId);
    if (!isOpen && hadFocus && entryTabId !== undefined) {
      buttons.focus(entryTabId);
    }
    requestDraw();
  }

  async function readTabs(): Promise<void> {
    readsWanted += 1;
    if (readsWanted > 1) return;
    try {
      let readsDone = 0;
      while (readsDone < readsWanted) {
        readsDone = readsWanted;
        showGraph(buildGraph(await listOpenTabs(), graphPage));
      }
    } finally {
      readsWanted = 0;
    }
  }

  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    if (width !== size.width || height !== size.height) {
      const scaled = layout.nodes.map(({ tabId, x, y }) => ({
        tabId,
        x: (x * width) / size.width,
        y: (y * height) / size.height,
      }));
      size = { width, height };
      layout = layOut(graph, scaled, size);
    }
    requestDraw();
  }

  function point(tabId: number | undefined): void {
    canvas.style.cursor = tabId === undefined ? "default" : "pointer";
    if (tabId === pointedTabId) return;
    pointedTabId = tabId;
    requestDraw();
  }

  canvas.addEventListener("pointermove", (event) => {
    point(nodeAt(layout, { x: event.offsetX, y: event.offsetY })?.tabId);
  });
  canvas.addEventListener("pointerleave", () => {
    point(undefined);
  });
  canvas.addEventListener("click", (event) => {
    const tabId =
      event.target === canvas
        ? nodeAt(layout, { x: event.offsetX, y: event.offsetY })?.tabId
        : buttons.tabIdOf(event.target);
    if (tabId !== undefined) void selectTab(tabId);
  });
  canvas.addEventListener("focusin", (event) => {
    entryTabId = buttons.tabIdOf(event.target);
    buttons.update(graph, entryTabId);
    requestDraw();
  });
  canvas.addEventListener("focusout", requestDraw);
  canvas.addEventListener("keydown", (event) => {
    const direction = arrowKeys.get(event.key);
    if (direction === undefined || entryTabId === undefined) return;
    event.preventDefault();
    const tabId = nextNode(
      layout.nodes,
      entryTabId,
      direction,
      layout.rowHeight,
    );
    if (tabId !== undefined) buttons.focus(tabId);
  });
  addEventListener("resize", resize);

  resize();
  onTabsChanged(() => void readTabs());
  void readTabs();
}

const canvas = document.querySelector("canvas");
const pen = canvas?.getContext("2d");
if (!canvas || !pen) {
  throw new Error("The graph can't be drawn. Reload this page.");
}
startGraph(canvas, pen);
