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
  openTab,
  selectTab,
  sendTaskChange,
} from "./browser-tabs.ts";
import { draw } from "./drawing.ts";
import { nextNode, type Direction } from "./domain/focus.ts";
import {
  buildGraph,
  nodeId,
  tabToSelect,
  type GraphNode,
  type NodeId,
  type SearchNode,
  type TaskNode,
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
import { matchTabs } from "./domain/saved-tasks.ts";
import { changeTasks, type TaskChange } from "./domain/task-changes.ts";
import { addTasks, savedTaskId } from "./domain/task-nodes.ts";
import { graphMessage } from "./domain/graph-message.ts";
import { listenForEscape, listenForInput, listenForName } from "./input.ts";
import {
  isOnTitle,
  nodeAt,
  nodeRadius,
  titleOffsetOf,
  type Point,
  type Size,
} from "./domain/layout.ts";
import { menuOf } from "./domain/node-menu-items.ts";
import { createNodeButtons } from "./node-buttons.ts";
import { createNodeMenu } from "./node-menu.ts";
import { oneAtATime, oncePerFrame } from "./scheduling.ts";

const menuGap = 4;

function startGraph(
  canvas: HTMLCanvasElement,
  pen: CanvasRenderingContext2D,
  nameBox: HTMLInputElement,
  status: HTMLElement,
  menuDialog: HTMLDialogElement,
): void {
  const buttons = createNodeButtons(canvas);
  const nodeMenu = createNodeMenu(
    menuDialog,
    (change) => void changeTask(change),
  );
  let views = startViews({ width: 1, height: 1 });
  let pointedId: NodeId | undefined;
  let renamedId: TaskNode["taskId"] | undefined;
  const unsavedChanges: TaskChange[] = [];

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
    const changes = [...unsavedChanges];
    const [canGroup, tasks, tabs] = await Promise.all([
      loadCanGroup(),
      readCurrentTasks(),
      listOpenTabs(),
    ]);
    const changed = matchTabs(changeTasks(tasks, changes), tabs);
    showGraph(addTasks(buildGraph(tabs, graphPage), changed));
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
    placeNameBox();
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
      placeNameBox();
    }
    requestDraw();
  }

  function point(id: NodeId | undefined, at?: Point): void {
    const canRename = id !== undefined && isOnOpenTaskName(id, at);
    const cursor = canRename ? "text" : "pointer";
    canvas.style.cursor = id === undefined ? "default" : cursor;
    canvas.title = canRename ? "Rename (F2)" : "";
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

  function isOnOpenTaskName(id: NodeId, at: Point | undefined): boolean {
    const { layout } = shownView(views);
    const node = layout.nodes.find((node) => nodeId(node) === id);
    return (
      id === views.opened?.taskId &&
      node !== undefined &&
      at !== undefined &&
      isOnTitle(layout, node, at)
    );
  }

  function startRenaming(id: NodeId): void {
    const node = views.graph.find((node) => nodeId(node) === id);
    if (!node || !("taskId" in node)) return;
    enter(id);
    renamedId = node.taskId;
    nameBox.value = node.title;
    nameBox.hidden = false;
    placeNameBox();
    nameBox.focus({ preventScroll: true });
    nameBox.select();
  }

  function placeNameBox(): void {
    if (renamedId === undefined) return;
    const { layout } = shownView(views);
    const node = layout.nodes.find((node) => nodeId(node) === renamedId);
    if (!node) {
      finishRenaming();
      return;
    }
    const { offsetWidth, offsetHeight } = nameBox;
    const left = node.x + titleOffsetOf(node, layout);
    const top = node.y - offsetHeight / 2;
    const { width, height } = views.size;
    nameBox.style.left = `${String(Math.max(0, Math.min(left, width - offsetWidth)))}px`;
    nameBox.style.top = `${String(Math.max(0, Math.min(top, height - offsetHeight)))}px`;
  }

  function finishRenaming(name?: string): void {
    const taskId = renamedId;
    if (taskId === undefined) return;
    renamedId = undefined;
    if (document.activeElement === nameBox) buttons.focus(taskId);
    nameBox.hidden = true;
    if (name === undefined) return;
    void changeTask({ how: "renamed", taskId: savedTaskId(taskId), name });
  }

  async function changeTask(change: TaskChange): Promise<void> {
    unsavedChanges.push(change);
    void readTabs();
    try {
      await sendTaskChange(change);
    } finally {
      unsavedChanges.splice(unsavedChanges.indexOf(change), 1);
      void readTabs();
    }
  }

  function select(id: NodeId, at?: Point): void {
    if (isOnOpenTaskName(id, at)) {
      startRenaming(id);
      return;
    }
    const node = views.graph.find((node) => nodeId(node) === id);
    if (!node) return;
    if ("taskId" in node) {
      if (views.opened) leave();
      else showViews(openTask(views, node.taskId));
      return;
    }
    const tabId = tabToSelect(node);
    if (tabId !== undefined) void selectTab(tabId);
    else if ("searchId" in node) void reopenSearch(node);
  }

  async function reopenSearch({ address, inTask }: SearchNode): Promise<void> {
    const tabId = await openTab(address);
    if (tabId === undefined || inTask === undefined) return;
    const taskId = savedTaskId(inTask);
    await changeTask({ how: "search reopened", tabId, taskId, address });
  }

  function openMenu(id: NodeId): void {
    const { layout } = shownView(views);
    const node = layout.nodes.find((node) => nodeId(node) === id);
    const menu = menuOf(views.graph, id, crypto.randomUUID());
    if (!node || !menu) return;
    const gap = nodeRadius(node, layout.radius) + menuGap;
    nodeMenu.open(menu, { x: node.x + gap, y: node.y + gap });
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
    onRename: startRenaming,
    onOpenMenu: openMenu,
    onFocus: enter,
    onBlur: requestDraw,
    onArrow: moveFocus,
  });
  listenForName(nameBox, { onSave: finishRenaming, onCancel: finishRenaming });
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
const nameBox = document.querySelector("input");
const status = document.querySelector<HTMLElement>("[role=status]");
const menuDialog = document.querySelector<HTMLDialogElement>("#node-menu");
if (!canvas || !pen || !nameBox || !status || !menuDialog) {
  throw new Error("The graph can't be drawn. Reload this page.");
}
startGraph(canvas, pen, nameBox, status, menuDialog);
