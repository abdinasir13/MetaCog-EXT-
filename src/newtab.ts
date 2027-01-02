import {
  loadCanGroup,
  onCanGroupChanged,
  onTasksSaved,
  readCurrentTasks,
} from "./browser-storage.ts";
import {
  graphPage,
  listOpenTabs,
  onTabsChanged,
  selectTab,
} from "./browser-tabs.ts";
import { draw } from "./drawing.ts";
import { nextNode, type Direction } from "./domain/focus.ts";
import { updateGraph, type GraphState } from "./domain/graph-state.ts";
import {
  buildGraph,
  nodeId,
  tabToSelect,
  type GraphNode,
  type NodeId,
} from "./domain/graph.ts";
import { addTasks } from "./domain/task-nodes.ts";
import { graphMessage } from "./domain/graph-message.ts";
import { listenForInput } from "./input.ts";
import { layOut, nodeAt, resizeLayout, type Size } from "./domain/layout.ts";
import { createNodeButtons } from "./node-buttons.ts";
import { oneAtATime, oncePerFrame } from "./scheduling.ts";

function startGraph(
  canvas: HTMLCanvasElement,
  pen: CanvasRenderingContext2D,
  status: HTMLElement,
): void {
  const buttons = createNodeButtons(canvas);
  let size: Size = { width: 0, height: 0 };
  let state: GraphState = {
    graph: [],
    layout: layOut([], [], { width: 1, height: 1 }),
    entryTabId: undefined,
  };
  let pointedId: NodeId | undefined;

  const requestDraw = oncePerFrame(() => {
    draw(pen, {
      layout: state.layout,
      size,
      pixelRatio: devicePixelRatio,
      pointedId,
      focusedId: focusedId(),
      windowHasFocus: document.hasFocus(),
    });
  }, requestAnimationFrame);

  const readTabs = oneAtATime(async () => {
    const [canGroup, tasks, tabs] = await Promise.all([
      loadCanGroup(),
      readCurrentTasks(),
      listOpenTabs(),
    ]);
    showGraph(addTasks(buildGraph(tabs, graphPage), tasks));
    showMessage(canGroup);
  });

  function focusedId(): NodeId | undefined {
    return buttons.idOf(document.activeElement);
  }

  function showGraph(nodes: readonly GraphNode[]): void {
    const hadFocus = focusedId() !== undefined;
    const update = updateGraph(state, nodes, size, hadFocus);
    if (!update) return;
    state = update.state;
    buttons.update(state.graph, state.entryTabId);
    if (update.tabIdToFocus !== undefined) buttons.focus(update.tabIdToFocus);
    requestDraw();
  }

  function showMessage(canGroup: boolean): void {
    const message = graphMessage(state.graph.length, canGroup);
    const text = message?.text ?? "";
    if (status.textContent === text) return;
    status.textContent = text;
    status.dataset.about = message?.about ?? "";
    resize();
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

  function point(id: NodeId | undefined): void {
    canvas.style.cursor = id === undefined ? "default" : "pointer";
    if (id === pointedId) return;
    pointedId = id;
    requestDraw();
  }

  function enter(id: NodeId | undefined): void {
    state = { ...state, entryTabId: id };
    buttons.update(state.graph, id);
    requestDraw();
  }

  function moveFocus(direction: Direction): void {
    const { entryTabId, layout } = state;
    if (entryTabId === undefined) return;
    const { nodes, rowHeight } = layout;
    const id = nextNode(nodes, entryTabId, direction, rowHeight);
    if (id !== undefined) buttons.focus(id);
  }

  function select(id: NodeId): void {
    const node = state.graph.find((node) => nodeId(node) === id);
    const tabId = node && tabToSelect(node);
    if (tabId !== undefined) void selectTab(tabId);
  }

  listenForInput(canvas, {
    tabAt: (at) => {
      const node = nodeAt(state.layout, at);
      return node && nodeId(node);
    },
    tabOf: buttons.idOf,
    onPoint: point,
    onSelect: select,
    onFocus: enter,
    onBlur: requestDraw,
    onArrow: moveFocus,
  });
  addEventListener("resize", resize);

  resize();
  onTabsChanged(() => void readTabs());
  onTasksSaved(() => void readTabs());
  onCanGroupChanged(() => void readTabs());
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
const status = document.querySelector<HTMLElement>("[role=status]");
if (!canvas || !pen || !status) {
  throw new Error("The graph can't be drawn. Reload this page.");
}
startGraph(canvas, pen, status);
