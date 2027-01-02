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
import {
  buildGraph,
  nodeId,
  tabToSelect,
  type GraphNode,
  type NodeId,
} from "./domain/graph.ts";
import {
  enterNode,
  leaveTask,
  openTask,
  resizeViews,
  shownView,
  startViews,
  updateViews,
  type Views,
} from "./domain/views.ts";
import { addTasks } from "./domain/task-nodes.ts";
import { graphMessage } from "./domain/graph-message.ts";
import { listenForEscape, listenForInput } from "./input.ts";
import { nodeAt, type Size } from "./domain/layout.ts";
import { createNodeButtons } from "./node-buttons.ts";
import { oneAtATime, oncePerFrame } from "./scheduling.ts";

function startGraph(
  canvas: HTMLCanvasElement,
  pen: CanvasRenderingContext2D,
  status: HTMLElement,
): void {
  const buttons = createNodeButtons(canvas);
  let views = startViews({ width: 1, height: 1 });
  let pointedId: NodeId | undefined;

  const requestDraw = oncePerFrame(() => {
    draw(pen, {
      layout: shownView(views).layout,
      size: views.size,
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
    const update = updateViews(views, nodes, focusedId() !== undefined);
    showViews(update.views, update.idToFocus);
  }

  function showViews(next: Views, idToFocus?: NodeId): void {
    const before = views;
    views = next;
    const shown = shownView(views);
    if (shown === shownView(before)) return;
    buttons.update(shown.graph, shown.entryTabId, views.opened?.taskId);
    if (idToFocus !== undefined) buttons.focus(idToFocus);
    if (views.opened?.taskId !== before.opened?.taskId) point(undefined);
    requestDraw();
  }

  function showMessage(canGroup: boolean): void {
    const message = graphMessage(views.graph.length, canGroup);
    const text = message?.text ?? "";
    if (status.textContent === text) return;
    status.textContent = text;
    status.dataset.about = message?.about ?? "";
    resize();
  }

  function resize(): void {
    const newSize = fitCanvas(canvas);
    const { width, height } = views.size;
    if (newSize.width !== width || newSize.height !== height) {
      views = resizeViews(views, newSize);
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
    views = enterNode(views, id);
    buttons.update(shownView(views).graph, id, views.opened?.taskId);
    requestDraw();
  }

  function moveFocus(direction: Direction): void {
    const { entryTabId, layout } = shownView(views);
    if (entryTabId === undefined) return;
    const { nodes, rowHeight } = layout;
    const id = nextNode(nodes, entryTabId, direction, rowHeight);
    if (id !== undefined) buttons.focus(id);
  }

  function select(id: NodeId): void {
    const node = views.graph.find((node) => nodeId(node) === id);
    if (!node) return;
    if ("taskId" in node) {
      if (views.opened) leave();
      else showViews(openTask(views, node.taskId));
      return;
    }
    const tabId = tabToSelect(node);
    if (tabId !== undefined) void selectTab(tabId);
  }

  function leave(): void {
    if (!views.opened) return;
    const update = leaveTask(views, focusedId() !== undefined);
    showViews(update.views, update.idToFocus);
  }

  listenForInput(canvas, {
    tabAt: (at) => {
      const node = nodeAt(shownView(views).layout, at);
      return node && nodeId(node);
    },
    tabOf: buttons.idOf,
    onPoint: point,
    onSelect: select,
    onSelectNothing: leave,
    onFocus: enter,
    onBlur: requestDraw,
    onArrow: moveFocus,
  });
  listenForEscape(window, leave);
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
