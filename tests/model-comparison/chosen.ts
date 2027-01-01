import type { TextFrom } from "./page-text.ts";

export const chosen: {
  candidate: string;
  textFrom: TextFrom;
  typicalRemoved: boolean;
  closeEnough: number;
} = {
  candidate: "gte-small",
  textFrom: "title and address",
  typicalRemoved: true,
  closeEnough: 0.11,
};
