import type { TextFrom } from "./page-text.ts";
import type { Rule } from "./scoring.ts";

export const chosen: {
  candidate: string;
  rule: Rule;
  textFrom: TextFrom;
  typicalRemoved: boolean;
  closeEnough: number;
} = {
  candidate: "gte-small",
  rule: "joining similar tasks",
  textFrom: "title and address",
  typicalRemoved: true,
  closeEnough: 0.11,
};
