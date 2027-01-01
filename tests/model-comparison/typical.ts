import type { Typical } from "./candidates.ts";

const directionsRemoved = {
  average: 0,
  "average and 8 directions": 8,
} as const;

export type TypicalRemoved = "nothing" | keyof typeof directionsRemoved;
export const typicalChoices: readonly TypicalRemoved[] = [
  "nothing",
  "average",
  "average and 8 directions",
];
export const nothingTypical: Typical<string> = {
  pages: [],
  directionsRemoved: 0,
};

export function typicalOf(
  texts: readonly string[],
  removed: TypicalRemoved,
): Typical<string> {
  return removed === "nothing"
    ? nothingTypical
    : { pages: texts, directionsRemoved: directionsRemoved[removed] };
}
