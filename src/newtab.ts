import {
  graphPage,
  listOpenTabs,
  onTabsChanged,
  selectTab,
} from "./browser-tabs.ts";
import { draw } from "./drawing.ts";
import { entryNode, nextNode, type Direction } from "./domain/focus.ts";
import { buildGraph, type TabNode } from "./domain/graph.ts";
import { listenForInput } from "./input.ts";
import {
  layOut,
  nodeAt,
  resizeLayout,
  updateLayout,
  type Layout,
  type Size,
} from "./domain/layout.ts";
import { createNodeButtons } from "./node-buttons.ts";
import { oneAtATime, oncePerFrame } from "./scheduling.ts";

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

  const requestDraw = oncePerFrame(() => {
    draw(pen, {
      layout,
      size,
      pixelRatio: devicePixelRatio,
      pointedTabId,
      focusedTabId: document.hasFocus() ? focusedTabId() : undefined,
    });
  }, requestAnimationFrame);

  const readTabs = oneAtATime(async () => {
    showGraph(buildGraph(await listOpenTabs(), graphPage));
  });

  function focusedTabId(): number | undefined {
    return buttons.tabIdOf(document.activeElement);
  }

  function showGraph(nodes: TabNode[]): void {
    if (JSON.stringify(nodes) === JSON.stringify(graph)) return;
    const previousNodes = layout.nodes;
    const previousEntry = entryTabId;
    const hadFocus = focusedTabId() !== undefined;
    graph = nodes;
    layout = updateLayout(layout, graph, size);
    entryTabId = entryNode(layout.nodes, previousNodes, previousEntry, size);
    buttons.update(graph, entryTabId);
    if (hadFocus && entryTabId !== undefined && entryTabId !== previousEntry) {
      buttons.focus(entryTabId);
    }
    requestDraw();
  }

  function resize(): void {
    const newSize = fitCanvas(canvas);
    if (newSize.width !== size.width || newSize.height !== size.height) {
      layout = resizeLayout(layout, graph, size, newSize);
      size = newSize;
    }
    requestDraw();
  }

  function point(tabId: number | undefined): void {
    canvas.style.cursor = tabId === undefined ? "default" : "pointer";
    if (tabId === pointedTabId) return;
    pointedTabId = tabId;
    requestDraw();
  }

  function enter(tabId: number | undefined): void {
    entryTabId = tabId;
    buttons.update(graph, entryTabId);
    requestDraw();
  }

  function moveFocus(direction: Direction): void {
    if (entryTabId === undefined) return;
    const { nodes, rowHeight } = layout;
    const tabId = nextNode(nodes, entryTabId, direction, rowHeight);
    if (tabId !== undefined) buttons.focus(tabId);
  }

  listenForInput(canvas, {
    tabAt: (at) => nodeAt(layout, at)?.tabId,
    tabOf: buttons.tabIdOf,
    onPoint: point,
    onSelect: (tabId) => void selectTab(tabId),
    onFocus: enter,
    onBlur: requestDraw,
    onArrow: moveFocus,
  });
  addEventListener("resize", resize);

  resize();
  onTabsChanged(() => void readTabs());
  void readTabs();
}

function fitCanvas(canvas: HTMLCanvasElement): Size {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  return { width, height };
}

const canvas = document.querySelector("canvas");
const pen = canvas?.getContext("2d");
if (!canvas || !pen) {
  throw new Error("The graph can't be drawn. Reload this page.");
}
startGraph(canvas, pen);
