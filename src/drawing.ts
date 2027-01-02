import type { GraphNode, NodeId } from "./domain/graph.ts";
import { highlights } from "./domain/highlight.ts";
import {
  linesToTabs,
  nodeRadius,
  titleOffsetOf,
  type Layout,
  type PlacedNode,
  type Size,
} from "./domain/layout.ts";
import {
  fitTitle,
  fullTitleRoom,
  placeFullTitle,
  titlePanel,
  titlePanelBorder,
} from "./domain/title.ts";

const colors = {
  titlePanel: "#122030",
  titlePanelEdge: "#ffffff30",
  node: "#f2f6fa",
  count: "#101c28",
  title: "#f7fafd",
  titleOutline: "#1422318c",
  glow: "#f2f6fa21",
  line: "#f2f6fa66",
};
const fontFamily =
  'Inter, "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
const titleFont = `400 12px ${fontFamily}`;
const taskNameFont = `600 14px ${fontFamily}`;
const largestCountSize = 13;
const lineWidth = 1.5;
const glowWidth = 5;
const ringGap = 3;
const ringWidth = 2;

export type Scene = {
  layout: Layout;
  size: Size;
  pixelRatio: number;
  pointedId: NodeId | undefined;
  focusedId: NodeId | undefined;
  windowHasFocus: boolean;
};

export function draw(pen: CanvasRenderingContext2D, scene: Scene): void {
  const { layout, size, pixelRatio } = scene;
  pen.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  pen.clearRect(0, 0, size.width, size.height);
  pen.textBaseline = "middle";
  pen.lineJoin = "round";

  const highlighted = highlights(
    layout.nodes,
    scene.pointedId,
    scene.focusedId,
    scene.windowHasFocus,
  );
  drawLines(pen, layout);
  for (const node of layout.nodes) drawNode(pen, node, layout);
  for (const { node, glow, ring } of highlighted) {
    pen.font = fontOf(node);
    const radius = nodeRadius(node, layout.radius);
    if (cutTitle(pen, node) !== node.title) {
      drawFullTitle(pen, node, layout, size);
    }
    if (glow) drawGlow(pen, node, radius);
    if (ring) drawRing(pen, node, radius);
  }
}

function drawLines(pen: CanvasRenderingContext2D, layout: Layout): void {
  pen.strokeStyle = colors.line;
  pen.lineWidth = lineWidth;
  pen.beginPath();
  for (const { from, to } of linesToTabs(layout)) {
    pen.moveTo(from.x, from.y);
    pen.lineTo(to.x, to.y);
  }
  pen.stroke();
}

function fontOf(node: GraphNode): string {
  return "taskId" in node ? taskNameFont : titleFont;
}

function drawNode(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  layout: Layout,
): void {
  const radius = nodeRadius(node, layout.radius);
  pen.font = fontOf(node);
  fillCircle(pen, node, radius, colors.node);
  const title = cutTitle(pen, node);
  if (title)
    drawTitle(pen, title, node.x + titleOffsetOf(node, layout), node.y);
  if ("taskId" in node) drawTabCount(pen, node, node.tabCount, radius);
}

function drawTabCount(
  pen: CanvasRenderingContext2D,
  { x, y }: PlacedNode,
  tabCount: number,
  radius: number,
): void {
  const count = String(tabCount);
  const size = Math.min(
    largestCountSize,
    radius * 1.1,
    (radius * 2.6) / count.length,
  );
  pen.font = `650 ${String(size)}px ${fontFamily}`;
  pen.textAlign = "center";
  pen.fillStyle = colors.count;
  pen.fillText(count, x, y);
  pen.textAlign = "start";
}

function cutTitle(pen: CanvasRenderingContext2D, node: PlacedNode): string {
  return fitTitle(node.title, node.titleWidth, (text) => textWidth(pen, text));
}

function drawFullTitle(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  layout: Layout,
  size: Size,
): void {
  const title = fitTitle(node.title, fullTitleRoom(size), (text) =>
    textWidth(pen, text),
  );
  const width = textWidth(pen, title);
  const place = placeFullTitle(
    node,
    width,
    {
      radius: nodeRadius(node, layout.radius),
      titleOffset: titleOffsetOf(node, layout),
    },
    size,
  );
  const panel = titlePanel(place, width);

  pen.fillStyle = colors.titlePanel;
  pen.strokeStyle = colors.titlePanelEdge;
  pen.lineWidth = titlePanelBorder;
  pen.beginPath();
  pen.roundRect(panel.x, panel.y, panel.width, panel.height, 6);
  pen.fill();
  pen.stroke();
  drawTitle(pen, title, place.x, place.y);
}

function drawTitle(
  pen: CanvasRenderingContext2D,
  title: string,
  x: number,
  y: number,
): void {
  pen.strokeStyle = colors.titleOutline;
  pen.lineWidth = 3;
  pen.strokeText(title, x, y);
  pen.fillStyle = colors.title;
  pen.fillText(title, x, y);
}

function drawGlow(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  radius: number,
): void {
  fillCircle(pen, node, radius + glowWidth, colors.glow);
}

function drawRing(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  radius: number,
): void {
  pen.strokeStyle = colors.title;
  pen.lineWidth = ringWidth;
  pen.beginPath();
  pen.arc(node.x, node.y, radius + ringGap, 0, Math.PI * 2);
  pen.stroke();
}

function fillCircle(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  radius: number,
  color: string,
): void {
  pen.fillStyle = color;
  pen.beginPath();
  pen.arc(node.x, node.y, radius, 0, Math.PI * 2);
  pen.fill();
}

function textWidth(pen: CanvasRenderingContext2D, text: string): number {
  return pen.measureText(text).width;
}
