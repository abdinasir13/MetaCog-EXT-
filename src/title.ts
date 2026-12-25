import type { Layout, Point, Size } from "./layout.ts";

const longestDrawnTitle = 500;
export const edgeGap = 5;

export function fitTitle(
  title: string,
  width: number,
  measure: (text: string) => number,
): string {
  const characters = Array.from(title.slice(0, longestDrawnTitle));
  const whole = characters.join("");
  if (measure(whole) <= width) return whole;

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
  const roomBelow = node.y + radius + 26 <= size.height;
  return {
    x: Math.max(edgeGap * 2, end - titleWidth),
    y: node.y + (roomBelow ? 1 : -1) * (radius + 16),
  };
}

function shorten(characters: readonly string[], length: number): string {
  return `${characters.slice(0, length).join("").trimEnd()}…`;
}
