import type { TextFrom } from "./page-text.ts";
import type { TypicalRemoved } from "./typical.ts";

export const chosen: {
  candidate: string;
  textFrom: TextFrom;
  typicalRemoved: TypicalRemoved;
  sameSiteBonus: number;
  closeEnough: number;
} = {
  candidate: "gte-small",
  textFrom: "title and address",
  typicalRemoved: "average and 8 directions",
  sameSiteBonus: 0.4,
  closeEnough: 0.12,
};
