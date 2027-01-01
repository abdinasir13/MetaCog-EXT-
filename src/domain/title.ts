import type { Layout, Point, Size } from "./layout.ts";

const longestDrawnTitle = 500;
const edgeGap = 5;
const titlePanelHeight = 22;
export const titlePanelBorder = 1;

export function fitTitle(
  title: string,
  width: number,
  measure: (text: string) => number,
): string {
  const characters = Array.from(title.slice(0, drawnLength(title)));
  const longest =
    title.length > longestDrawnTitle
      ? shorten(characters, characters.length)
      : title;
  if (measure(longest) <= width) return longest;

  let fits = 0;
  let tooLong = characters.length;
  while (tooLong - fits > 1) {
    const middle = Math.floor((fits + tooLong) / 2);
    if (measure(shorten(characters, middle)) <= width) fits = middle;
    else tooLong = middle;
  }
  return fits === 0 ? "" : shorten(characters, fits);
}

export function placeFullTitle(
  node: Point,
  titleWidth: number,
  { radius, titleOffset }: Pick<Layout, "radius" | "titleOffset">,
  size: Size,
): Point {
  const right = node.x + titleOffset;
  const end = size.width - edgeGap * 2;
  if (right + titleWidth <= end) return { x: right, y: node.y };
  const distance = radius + edgeGap + titlePanelHeight / 2;
  const below = node.y + distance;
  const panelBottom = below + (titlePanelHeight + titlePanelBorder) / 2;
  return {
    x: Math.max(edgeGap * 2, end - titleWidth),
    y: panelBottom <= size.height ? below : node.y - distance,
  };
}

export function fullTitleRoom(graph: Size): number {
  return graph.width - edgeGap * 4;
}

export function titlePanel(title: Point, titleWidth: number): Point & Size {
  return {
    x: title.x - edgeGap,
    y: title.y - titlePanelHeight / 2,
    width: titleWidth + edgeGap * 2,
    height: titlePanelHeight,
  };
}

function drawnLength(title: string): number {
  const lastCharacter = title.codePointAt(longestDrawnTitle - 1) ?? 0;
  const splitsEmoji = lastCharacter > 0xffff;
  return splitsEmoji ? longestDrawnTitle - 1 : longestDrawnTitle;
}

function shorten(characters: readonly string[], length: number): string {
  return `${characters.slice(0, length).join("").trimEnd()}…`;
}
