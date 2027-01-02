import { searchText } from "../../src/domain/search.ts";
import type { SessionPage } from "../../src/domain/session.ts";

type Page = Pick<SessionPage, "title" | "address">;

const textFrom = {
  title: ({ title }: Page) => title,
  "title and site": ({ title, address }: Page) => `${title} ${siteOf(address)}`,
  "title and address": ({ title, address }: Page) =>
    `${title} ${siteOf(address)} ${wordsIn(new URL(address).pathname)}`,
} as const;

export type TextFrom = keyof typeof textFrom;
export const textChoices: readonly TextFrom[] = [
  "title",
  "title and site",
  "title and address",
];

export function pageText(page: Page, from: TextFrom): string {
  return (searchText(page.address) ?? textFrom[from](page)).trim();
}

export function textsOf(pages: readonly Page[], from: TextFrom): string[] {
  return pages.map((page) => pageText(page, from));
}

function siteOf(address: string): string {
  const names = new URL(address).hostname.replace(/^www\./, "").split(".");
  return names.slice(0, -1).join(" ");
}

function wordsIn(path: string): string {
  return (decodeURIComponent(path).match(/\p{L}+/gu) ?? []).join(" ");
}
