import {
  graphPage,
  listOpenTabs,
  onTabsChanged,
  selectTab,
} from "./browser-tabs.ts";
import { draw } from "./drawing.ts";
import { nextNode, type Direction } from "./domain/focus.ts";
import { updateGraph, type GraphState } from "./domain/graph-state.ts";
import { buildGraph, type TabNode } from "./domain/graph.ts";
import { listenForInput } from "./input.ts";
import { layOut, nodeAt, resizeLayout, type Size } from "./domain/layout.ts";
import { createNodeButtons } from "./node-buttons.ts";
import { oneAtATime, oncePerFrame } from "./scheduling.ts";

function startGraph(
  canvas: HTMLCanvasElement,
  pen: CanvasRenderingContext2D,
): void {
  const buttons = createNodeButtons(canvas);
  let size: Size = { width: 0, height: 0 };
  let state: GraphState = {
    graph: [],
    layout: layOut([], [], { width: 1, height: 1 }),
    entryTabId: undefined,
  };
  let pointedTabId: number | undefined;

  const requestDraw = oncePerFrame(() => {
    draw(pen, {
      layout: state.layout,
      size,
      pixelRatio: devicePixelRatio,
      pointedTabId,
      focusedTabId: focusedTabId(),
      windowHasFocus: document.hasFocus(),
    });
  }, requestAnimationFrame);

  const readTabs = oneAtATime(async () => {
    showGraph(buildGraph(await listOpenTabs(), graphPage));
  });

  function focusedTabId(): number | undefined {
    return buttons.tabIdOf(document.activeElement);
  }

  function showGraph(nodes: TabNode[]): void {
    const hadFocus = focusedTabId() !== undefined;
    const update = updateGraph(state, nodes, size, hadFocus);
    if (!update) return;
    state = update.state;
    buttons.update(state.graph, state.entryTabId);
    if (update.tabIdToFocus !== undefined) buttons.focus(update.tabIdToFocus);
    requestDraw();
  }

  function resize(): void {
    const newSize = fitCanvas(canvas);
    if (newSize.width !== size.width || newSize.height !== size.height) {
      const { layout, graph } = state;
      state = { ...state, layout: resizeLayout(layout, graph, size, newSize) };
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
    state = { ...state, entryTabId: tabId };
    buttons.update(state.graph, tabId);
    requestDraw();
  }

  function moveFocus(direction: Direction): void {
    const { entryTabId, layout } = state;
    if (entryTabId === undefined) return;
    const { nodes, rowHeight } = layout;
    const tabId = nextNode(nodes, entryTabId, direction, rowHeight);
    if (tabId !== undefined) buttons.focus(tabId);
  }

  listenForInput(canvas, {
    tabAt: (at) => nodeAt(state.layout, at)?.tabId,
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
