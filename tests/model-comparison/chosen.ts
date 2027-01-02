import type { TextFrom } from "../../src/domain/page-text.ts";
import {
  closeEnough,
  sameSiteBonus,
  textFrom,
} from "../../src/on-device-model.ts";
import type { TypicalRemoved } from "./typical.ts";

export const chosen: {
  candidate: string;
  textFrom: TextFrom;
  typicalRemoved: TypicalRemoved;
  sameSiteBonus: number;
  closeEnough: number;
} = {
  candidate: "gte-small",
  textFrom,
  typicalRemoved: "average and 8 directions",
  sameSiteBonus,
  closeEnough,
};
