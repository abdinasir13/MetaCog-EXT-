import type { Layout, PlacedNode, Size } from "./layout.ts";
import { fitTitle } from "./title.ts";

const colors = {
  titlePanel: "#122030",
  titlePanelEdge: "#ffffff30",
  node: "#f2f6fa",
  title: "#f7fafd",
  titleOutline: "#1422318c",
  glow: "#f2f6fa21",
};
const titleFont =
  '400 12px Inter, "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
const glowWidth = 5;
const ringGap = 3;
const ringWidth = 2;
const edgeGap = 5;

export type Scene = {
  layout: Layout;
  size: Size;
  pixelRatio: number;
  pointedTabId: number | undefined;
  focusedTabId: number | undefined;
};

export function draw(pen: CanvasRenderingContext2D, scene: Scene): void {
  const { layout, size, pixelRatio, pointedTabId, focusedTabId } = scene;
  pen.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  pen.clearRect(0, 0, size.width, size.height);
  pen.font = titleFont;
  pen.textBaseline = "middle";
  pen.lineJoin = "round";

  const highlighted = layout.nodes.filter(
    ({ tabId }) => tabId === pointedTabId || tabId === focusedTabId,
  );
  for (const node of layout.nodes) drawNode(pen, node, layout);
  for (const node of highlighted) {
    if (cutTitle(pen, node) !== node.title) {
      drawFullTitle(pen, node, layout, size);
    }
    if (node.tabId === pointedTabId) drawGlow(pen, node, layout.radius);
    if (node.tabId === focusedTabId) drawRing(pen, node, layout.radius);
  }
}

function drawNode(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  { radius, titleOffset }: Layout,
): void {
  fillCircle(pen, node, radius, colors.node);
  const title = cutTitle(pen, node);
  if (title) drawTitle(pen, title, node.x + titleOffset, node.y);
}

function cutTitle(pen: CanvasRenderingContext2D, node: PlacedNode): string {
  return fitTitle(node.title, node.titleWidth, (text) => textWidth(pen, text));
}

function drawFullTitle(
  pen: CanvasRenderingContext2D,
  node: PlacedNode,
  { radius, titleOffset }: Layout,
  size: Size,
): void {
  const title = fitTitle(node.title, size.width - edgeGap * 4, (text) =>
    textWidth(pen, text),
  );
  const width = textWidth(pen, title);
  const right = node.x + titleOffset;
  const fitsRight = right + width <= size.width - edgeGap * 2;
  const x = fitsRight
    ? right
    : Math.max(edgeGap * 2, size.width - edgeGap * 2 - width);
  const roomBelow = node.y + radius + 26 <= size.height;
  const y = fitsRight ? node.y : node.y + (roomBelow ? 1 : -1) * (radius + 16);

  pen.fillStyle = colors.titlePanel;
  pen.strokeStyle = colors.titlePanelEdge;
  pen.lineWidth = 1;
  pen.beginPath();
  pen.roundRect(x - edgeGap, y - 11, width + edgeGap * 2, 22, 6);
  pen.fill();
  pen.stroke();
  drawTitle(pen, title, x, y);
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
