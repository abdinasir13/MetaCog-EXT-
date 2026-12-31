import { selectTab } from "../../src/browser-tabs.ts";

export const pageTitle = document.title;
export const nowMs = Date.now();
export const chance = Math.random();
export const select = selectTab;
export const lazy = () => import("../../src/browser-tabs.ts");
